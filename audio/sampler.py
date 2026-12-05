"""Render song.json (notes + sustain pedal) to a stereo WAV using the
Salamander Grand Piano samples. Usage:

    python3 audio/sampler.py song.json samples_dir out.wav

Timing: a note's onset lands exactly at (leadIn + note.start) seconds, so the
audio is sample-aligned with the video's hit line.
"""
import json
import sys
import wave

import numpy as np

SR = 48000
NAMES = {0: "C", 3: "D#", 6: "F#", 9: "A"}
SAMPLED = list(range(21, 109, 3))  # A0, C1, D#1, F#1 ... C8
REVERB_MIX = 0.16
RT60 = 1.9


def read_wav(path):
    with wave.open(path, "rb") as w:
        assert w.getframerate() == SR and w.getnchannels() == 2 and w.getsampwidth() == 2
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return data.reshape(-1, 2).astype(np.float32) / 32768.0


class Piano:
    def __init__(self, folder):
        self.folder = folder
        self.cache = {}

    def sample(self, pitch, layer):
        key = (pitch, layer)
        if key not in self.cache:
            name = f"{NAMES[pitch % 12]}{pitch // 12 - 1}v{layer}.wav"
            x = read_wav(f"{self.folder}/{name}")
            # Trim leading silence so the hammer strike is at sample 0.
            env = np.abs(x).max(axis=1)
            onset = int(np.argmax(env > env.max() * 0.02))
            self.cache[key] = x[max(0, onset - 48):]
        return self.cache[key]

    def release(self, pitch):
        key = ("rel", pitch)
        if key not in self.cache:
            try:
                self.cache[key] = read_wav(f"{self.folder}/rel{pitch - 20}.wav")
            except FileNotFoundError:
                self.cache[key] = np.zeros((1, 2), np.float32)
        return self.cache[key]


def pedal_up_after(pedal, t):
    """Effective damper time for a key released at t, given pedal events."""
    down = False
    for e in pedal:
        if e["time"] > t:
            if down and not e["down"]:
                return e["time"]
            if not down:
                break
        down = e["down"]
    return None if down else t


def release_tau(pitch):
    if pitch >= 89:  # no dampers above ~F6: strings ring on
        return 0.9
    return 0.06 + (88 - pitch) / 67 * 0.22


def render(song, folder):
    piano = Piano(folder)
    lead, tail = song["leadIn"], song["tail"]
    total = int((lead + song["duration"] + tail) * SR) + SR
    out = np.zeros((total, 2), np.float32)
    notes = sorted(song["notes"], key=lambda n: n["start"])
    pedal = song.get("pedal", [])

    # Next strike of the same key cuts the previous voice.
    next_strike = {}
    cut = [None] * len(notes)
    for i in range(len(notes) - 1, -1, -1):
        cut[i] = next_strike.get(notes[i]["midi"])
        next_strike[notes[i]["midi"]] = notes[i]["start"]

    for i, n in enumerate(notes):
        pitch = n["midi"]
        src_pitch = min(SAMPLED, key=lambda s: abs(s - pitch))
        layer = int(np.clip(np.ceil(n["velocity"] * 16), 1, 16))
        src = piano.sample(src_pitch, layer)

        key_up = n["start"] + n["duration"]
        damp = pedal_up_after(pedal, key_up)
        end = damp if damp is not None else lead + song["duration"] + tail  # pedal never lifted
        if cut[i] is not None and cut[i] < end:
            end = cut[i]
            tau = 0.03
        else:
            tau = release_tau(pitch)
        sounding = end - n["start"]
        length = int((sounding + 5 * tau) * SR)

        ratio = 2 ** ((pitch - src_pitch) / 12)
        pos = np.arange(length) * ratio
        length = min(length, int((len(src) - 2) / ratio))
        if length <= 0:
            continue
        pos = pos[:length]
        idx = np.arange(len(src))
        voice = np.stack([np.interp(pos, idx, src[:, c]) for c in (0, 1)], axis=1)

        t = np.arange(length) / SR
        env = np.where(t < sounding, 1.0, np.exp(-(t - sounding) / tau)).astype(np.float32)
        voice *= env[:, None]

        start = int((lead + n["start"]) * SR)
        stop = min(start + length, total)
        out[start:stop] += voice[: stop - start]

        # Damper noise when the key itself (not the pedal) stops the string.
        if damp is not None and damp == key_up and pitch < 89:
            rel = piano.release(pitch) * (0.12 + 0.18 * n["velocity"])
            rs = int((lead + key_up) * SR)
            re = min(rs + len(rel), total)
            out[rs:re] += rel[: re - rs]

    return add_reverb(out)


def add_reverb(dry):
    rng = np.random.default_rng(3)
    n = int(RT60 * 1.3 * SR)
    t = np.arange(n) / SR
    decay = np.exp(-6.9 * t / RT60)
    ir = np.zeros((n, 2), np.float32)
    for c in range(2):
        noise = rng.standard_normal(n)
        # Darken the tail a little (short moving average = gentle low-pass).
        smooth = np.convolve(noise, np.ones(5) / 5, mode="same")
        ir[:, c] = smooth * decay
    pre = int(0.018 * SR)
    ir = np.concatenate([np.zeros((pre, 2), np.float32), ir])
    ir /= np.sqrt((ir**2).sum(axis=0))
    size = 1 << int(np.ceil(np.log2(len(dry) + len(ir))))
    wet = np.stack(
        [np.fft.irfft(np.fft.rfft(dry[:, c], size) * np.fft.rfft(ir[:, c], size), size)[: len(dry)] for c in (0, 1)],
        axis=1,
    )
    wet *= np.sqrt((dry**2).mean() / max((wet**2).mean(), 1e-12))
    return (1 - REVERB_MIX) * dry + REVERB_MIX * wet


def write_wav(path, x):
    peak = np.abs(x).max()
    if peak > 0:
        x = x / peak * 0.9
    data = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


if __name__ == "__main__":
    song_path, folder, out_path = sys.argv[1:4]
    with open(song_path) as f:
        song = json.load(f)
    write_wav(out_path, render(song, folder))

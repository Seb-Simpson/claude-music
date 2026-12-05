// Builds songs/deck-the-halls.mid: a two-hand piano arrangement of the
// public-domain carol "Deck the Halls" (traditional Welsh melody).
// Verse 1 is simple; verse 2 doubles the melody in octaves over a flowing
// left-hand arpeggio, then slows into a final rolled chord.
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import tonejs from '@tonejs/midi';
const {Midi} = tonejs;

const BPM = 112;
const PC = {C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11};
const p = (name) => {
  const [, n, o] = name.match(/^([A-G]#?)(\d)$/);
  return PC[n] + 12 * (Number(o) + 1);
};

// Melody: [pitch, beats]
const lineA = [
  ['G5', 1.5], ['F5', 0.5], ['E5', 1], ['D5', 1],
  ['C5', 1], ['D5', 1], ['E5', 1], ['C5', 1],
  ['D5', 0.5], ['E5', 0.5], ['F5', 0.5], ['D5', 0.5], ['E5', 1.5], ['D5', 0.5],
  ['C5', 1], ['B4', 1], ['C5', 2],
];
const lineC = [
  ['D5', 1.5], ['E5', 0.5], ['F5', 1], ['D5', 1],
  ['E5', 1.5], ['F5', 0.5], ['G5', 1], ['D5', 1],
  ['E5', 0.5], ['F#5', 0.5], ['G5', 1], ['A5', 0.5], ['B5', 0.5], ['C6', 1],
  ['B5', 1], ['A5', 1], ['G5', 2],
];
const lineD = [
  ['G5', 1.5], ['F5', 0.5], ['E5', 1], ['D5', 1],
  ['C5', 1], ['D5', 1], ['E5', 1], ['C5', 1],
  ['A5', 0.5], ['A5', 0.5], ['A5', 0.5], ['A5', 0.5], ['G5', 1.5], ['F5', 0.5],
  ['E5', 1], ['D5', 1], ['C5', 2],
];
const melody = [...lineA, ...lineA, ...lineC, ...lineD];

// Harmony: [root, quality, beats]; one entry list per 4-beat line.
const harmA = [['C', 'M', 2], ['G', 'M', 2], ['C', 'M', 4], ['G', '7', 2], ['C', 'M', 2], ['F', 'M', 1], ['G', '7', 1], ['C', 'M', 2]];
const harmC = [['D', 'm', 2], ['G', '7', 2], ['C', 'M', 2], ['G', 'M', 2], ['D', '7', 2], ['G', 'M', 2], ['G', 'M', 1], ['D', '7', 1], ['G', 'M', 2]];
const harmD = [['C', 'M', 2], ['G', 'M', 2], ['C', 'M', 4], ['F', 'M', 2], ['G', '7', 2], ['C', 'M', 1], ['G', '7', 1], ['C', 'M', 2]];
const harmony = [...harmA, ...harmA, ...harmC, ...harmD];

const QUAL = {M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10]};

// Deterministic humanisation.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const jitter = (amt) => (rand() - 0.5) * 2 * amt;

const midi = new Midi();
midi.header.setTempo(BPM);
midi.header.name = 'Deck the Halls';
const rh = midi.addTrack();
rh.name = 'Right Hand';
const lh = midi.addTrack();
lh.name = 'Left Hand';

const VERSE_BEATS = 64;
// Seconds for a beat position, with a ritardando over the last 4 beats of verse 2.
const RIT_START = 2 * VERSE_BEATS - 4;
const secPerBeat = 60 / BPM;
const toSec = (beat) => {
  if (beat <= RIT_START) return beat * secPerBeat;
  const x = beat - RIT_START; // beats into the rit; tempo slows linearly to 60%
  const slow = (b) => b + (0.4 / 8) * b * b; // integral of 1 + 0.1*b
  return (RIT_START + slow(x)) * secPerBeat;
};

const add = (track, pitch, beat, beats, vel, legato = 0.92) => {
  const time = Math.max(0, toSec(beat) + jitter(0.006));
  const end = toSec(beat + beats * legato);
  // Never put both hands on the same key at once.
  const other = track === rh ? lh : rh;
  if (other.notes.some((n) => n.midi === pitch && n.time < end && n.time + n.duration > time)) return;
  track.addNote({midi: pitch, time, duration: Math.max(0.05, end - time), velocity: Math.min(1, Math.max(0.1, vel + jitter(0.04)))});
};

const pedalAt = (beat) => {
  const t = toSec(beat);
  if (t > 0.03) rh.addCC({number: 64, time: t - 0.03, value: 0});
  rh.addCC({number: 64, time: t + 0.06, value: 1});
};

// Fit a chord root into a register starting at `floor`.
const place = (pc, floor) => floor + ((pc - (floor % 12) + 12) % 12);

for (let verse = 0; verse < 2; verse++) {
  const base = verse * VERSE_BEATS;
  // Melody
  let b = base;
  for (const [name, beats] of melody) {
    const accent = (b - base) % 4 === 0 ? 0.08 : 0;
    add(rh, p(name), b, beats, 0.74 + accent + verse * 0.06);
    if (verse === 1) add(rh, p(name) - 12, b, beats, 0.56 + accent);
    b += beats;
  }
  // Accompaniment
  b = base;
  for (const [root, q, beats] of harmony) {
    pedalAt(b);
    const r = place(PC[root], verse === 0 ? 41 : 48); // verse 1: F2–E3; verse 2: C3–B3 with octave below
    const tones = QUAL[q];
    if (verse === 0) {
      for (let k = 0; k < beats; k += 2) {
        const seg = Math.min(2, beats - k);
        add(lh, r, b + k, seg, 0.62);
        const chordBeat = seg === 2 ? 1 : 0;
        for (const t of tones.slice(0, 3)) add(lh, place((PC[root] + t) % 12, 55), b + k + chordBeat, seg - chordBeat || 1, 0.46);
      }
    } else {
      add(lh, r - 12, b, Math.min(beats, 2), 0.66);
      add(lh, r, b, Math.min(beats, 2), 0.6);
      const arp = [r + tones[2], r + 12, r + 12 + tones[1], r + 12 + tones[2]];
      for (let k = 0.5, i = 0; k < beats; k += 0.5, i++) add(lh, arp[i % arp.length], b + k, 0.5, 0.44, 0.98);
    }
    b += beats;
  }
}

// Final rolled C major chord.
const END = 2 * VERSE_BEATS;
pedalAt(END);
add(lh, p('C2'), END, 4, 0.7, 1);
add(lh, p('C3'), END + 0.05, 4, 0.62, 1);
['G3', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6'].forEach((n, i) => add(i < 2 ? lh : rh, p(n), END + 0.12 + i * 0.12, 4 - i * 0.12, 0.55 + i * 0.03, 1));
rh.addCC({number: 64, time: toSec(END + 5), value: 0});

const out = fileURLToPath(new URL('../songs/deck-the-halls.mid', import.meta.url));
writeFileSync(out, Buffer.from(midi.toArray()));
console.log(`wrote ${out} (${rh.notes.length + lh.notes.length} notes, ${midi.duration.toFixed(1)}s)`);

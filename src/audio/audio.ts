import type {SimEvent} from '../sim/world';

/** D dorian pentatonic-ish pool for event voices, low to high (Hz). */
const SCALE = [146.83, 174.61, 196, 220, 261.63, 293.66, 349.23, 392, 440, 523.25, 587.33, 698.46, 783.99, 880];
/** Slowly cycling pad chords (MIDI notes): Dm9, B♭maj7, Fmaj9, C6/9. */
const CHORDS = [
  [38, 50, 53, 57, 64],
  [34, 46, 50, 53, 57],
  [41, 48, 52, 57, 60],
  [36, 48, 50, 55, 57],
];
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/**
 * Generative score for the ecosystem: an ambient pad that drifts through four chords,
 * with every birth, kill and new species sounding where it happens on screen.
 * Built entirely from oscillators, noise and a synthesised reverb: no audio files.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private fxBus!: GainNode;
  private reverb!: ConvolverNode;
  private padVoices: {osc: OscillatorNode[]; gain: GainNode}[] = [];
  private chord = 0;
  private nextChordAt = 0;
  private budget = 0;
  private lastBudgetAt = 0;
  enabled = false;

  /** Must be called from a user gesture (browsers block audio until then). */
  async start() {
    if (!this.ctx) this.build();
    await this.ctx!.resume();
    this.enabled = true;
    this.master.gain.setTargetAtTime(0.9, this.ctx!.currentTime, 0.8);
  }

  stop() {
    if (!this.ctx) return;
    this.enabled = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  private build() {
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    // Reverb from a synthesised impulse: decaying stereo noise, darker as it fades.
    this.reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 4.5);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += (Math.random() * 2 - 1 - lp) * (0.6 - 0.5 * t);
        data[i] = lp * Math.pow(1 - t, 2.6);
      }
    }
    this.reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);
    this.fxBus = ctx.createGain();
    this.fxBus.gain.value = 0.5;
    this.fxBus.connect(this.master);
    this.fxBus.connect(this.reverb);

    // Pad: two detuned oscillators per chord tone through a slowly breathing low-pass.
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 700;
    padFilter.Q.value = 0.7;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.05;
    lfoGain.gain.value = 350;
    lfo.connect(lfoGain).connect(padFilter.frequency);
    lfo.start();
    const padGain = ctx.createGain();
    padGain.gain.value = 0.11;
    padFilter.connect(padGain);
    padGain.connect(this.master);
    padGain.connect(this.reverb);
    for (let v = 0; v < 5; v++) {
      const gain = ctx.createGain();
      gain.gain.value = v === 0 ? 0.5 : 0.22;
      gain.connect(padFilter);
      const osc = [-6, 6].map((cents, k) => {
        const o = ctx.createOscillator();
        o.type = k === 0 ? 'sine' : 'triangle';
        o.detune.value = cents;
        o.frequency.value = midiHz(CHORDS[0][v]);
        o.connect(gain);
        o.start();
        return o;
      });
      this.padVoices.push({osc, gain});
    }
    this.nextChordAt = ctx.currentTime + 14;
  }

  /** Call once a frame with the world's new events and a function giving each event's screen x (0..1). */
  update(events: SimEvent[], panOf: (x: number, y: number) => number) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const now = ctx.currentTime;
    if (now >= this.nextChordAt) {
      this.chord = (this.chord + 1) % CHORDS.length;
      this.padVoices.forEach((v, i) => v.osc.forEach((o) => o.frequency.setTargetAtTime(midiHz(CHORDS[this.chord][i]), now, 2.5)));
      this.nextChordAt = now + 14;
    }
    // A small note budget refills over time, so a busy sea stays musical rather than noisy.
    this.budget = Math.min(4, this.budget + (now - this.lastBudgetAt) * 3.5);
    this.lastBudgetAt = now;
    for (const e of events) {
      if (e.type === 'extinct') continue;
      if (e.type === 'species') {
        this.arpeggio(e.hue, panOf(e.x, e.y));
        continue;
      }
      const chance = e.type === 'birth' ? 0.35 : e.type === 'kill' ? 0.7 : 0.15;
      if (this.budget < 1 || Math.random() > chance) continue;
      this.budget -= 1;
      const pan = panOf(e.x, e.y);
      if (e.type === 'birth') this.bell(this.pitch(e.hue, 6), pan, 0.18);
      else if (e.type === 'kill') this.thump(pan);
      else this.bell(this.pitch(e.hue, 0), pan, 0.06);
    }
  }

  /** A species' colour picks its notes, so each lineage has its own voice. */
  private pitch(hue: number, octaveOffset: number) {
    const i = Math.floor(hue * 7) + octaveOffset;
    return SCALE[Math.max(0, Math.min(SCALE.length - 1, i))];
  }

  private voice(pan: number) {
    const ctx = this.ctx!;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan * 2 - 1)) * 0.8;
    p.connect(this.fxBus);
    return p;
  }

  private bell(freq: number, pan: number, level: number, at = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const out = this.voice(pan);
    for (const [ratio, amp, decay] of [[1, 1, 2.2], [2.76, 0.35, 0.9], [5.4, 0.12, 0.4]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq * ratio;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + decay + 0.05);
    }
  }

  private thump(pan: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const out = this.voice(pan);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.45);
    // A short filtered-noise splash on top.
    const n = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.15), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    n.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    const ng = ctx.createGain();
    ng.gain.value = 0.12;
    n.connect(f).connect(ng).connect(out);
    n.start(t);
  }

  private arpeggio(hue: number, pan: number) {
    const base = Math.floor(hue * 6);
    [0, 2, 4].forEach((step, i) => this.bell(SCALE[Math.min(SCALE.length - 1, base + 4 + step)], pan, 0.16, i * 0.11));
  }
}

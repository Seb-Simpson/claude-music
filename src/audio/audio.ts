import type {SimEvent} from '../sim/world';

/**
 * The score. Everything is synthesised live: no audio files.
 *
 *  bed     the pressure of deep water (filtered brown noise) and a slow, wide pad that moves
 *          through four modal chords
 *  life    births ring as glassy FM plucks pitched from the current chord, so the sea always
 *          plays in key; notes wait for the next beat of a slow pulse, so a busy sea makes
 *          rhythm, not clutter; kills are a soft, deep thud with a burst of bubbles
 *  you     a sonar ping when you pick a creature, bubbles when you feed, and far-off calls
 *          that answer from the dark now and then
 *
 * Sound placed in the sea is panned by its position on screen, and muffled with distance from
 * the centre of the view, the way water swallows high frequencies.
 *
 *   sources → ambience / music / sfx buses → (reverb, echo sends) → water filter → glue → limiter
 */

const BPM = 76;
const STEP = 60 / BPM / 2; // eighth notes
/** Modal chords in D minor (MIDI): Dm9, B♭maj9, Gm11, Fmaj9 / C. */
const CHORDS = [
  [38, 45, 53, 60, 64],
  [34, 41, 50, 57, 60],
  [43, 50, 53, 58, 60],
  [36, 48, 53, 57, 67],
];
const CHORD_SECONDS = 17;
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

type Spot = {pan: number; dist: number};

export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private water!: BiquadFilterNode;
  private ambience!: GainNode;
  private music!: GainNode;
  private musicFilter!: BiquadFilterNode;
  private sfx!: GainNode;
  private reverbSend!: GainNode;
  private echoSend!: GainNode;
  private white!: AudioBuffer;
  private pad: OscillatorNode[][] = [];
  private shimmer: OscillatorNode[] = [];
  private chord = 0;
  private nextChordAt = 0;
  private nextCallAt = 0;
  private slots = new Map<number, number>();
  private budget = 0;
  private lastTick = 0;
  private focus = false;
  private speed = 1;
  enabled = false;

  /** Must be called from a user gesture (browsers block audio until then). */
  async start() {
    if (!this.ctx) this.build();
    await this.ctx!.resume();
    this.enabled = true;
    this.out.gain.cancelScheduledValues(this.ctx!.currentTime);
    this.out.gain.setTargetAtTime(1, this.ctx!.currentTime, 0.5);
    // descend() overrides this when the sound starts with the dive.
    this.music.gain.setTargetAtTime(1, this.ctx!.currentTime, 1.5);
  }

  stop() {
    if (!this.ctx) return;
    this.enabled = false;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
  }

  suspend() {
    void this.ctx?.suspend();
  }

  async resume() {
    await this.ctx?.resume();
  }

  /** The plunge: a splash, a rush of water past the ears, and the world closing in overhead. */
  descend(seconds: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    // Splash.
    this.noiseBurst(this.sfx, t, 0.9, 'highpass', 1800, 600, 0.22, {pan: 0, dist: 0});
    // Rush: band of noise sweeping down as we sink, swelling then easing off.
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(140, t + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + seconds * 0.3);
    g.gain.linearRampToValueAtTime(0, t + seconds);
    src.connect(bp).connect(g).connect(this.ambience);
    src.start(t);
    src.stop(t + seconds + 0.1);
    // The water closes over: the master filter falls from open air to the deep.
    this.water.frequency.cancelScheduledValues(t);
    this.water.frequency.setValueAtTime(12000, t);
    this.water.frequency.exponentialRampToValueAtTime(this.deepCutoff(), t + seconds);
    // The pad rises out of the dark in the second half of the dive.
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setValueAtTime(0, t);
    this.music.gain.setValueAtTime(0, t + seconds * 0.35);
    this.music.gain.linearRampToValueAtTime(1, t + seconds * 1.1);
    this.nextCallAt = t + seconds + 20 + Math.random() * 20;
  }

  /** Following a creature brings you closer: the water filter opens a little. */
  setFocus(on: boolean) {
    this.focus = on;
    if (this.ctx) this.water.frequency.setTargetAtTime(this.deepCutoff(), this.ctx.currentTime, 0.6);
  }

  setSpeed(speed: number) {
    this.speed = speed;
  }

  private deepCutoff() {
    return this.focus ? 7500 : 4800;
  }

  private build() {
    const ctx = (this.ctx = new AudioContext({latencyHint: 'playback'}));
    // Output chain: water filter → gentle glue compression → limiter.
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.water = ctx.createBiquadFilter();
    this.water.type = 'lowpass';
    this.water.frequency.value = this.deepCutoff();
    this.water.Q.value = 0.4;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -22;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.03;
    glue.release.value = 0.4;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.002;
    limit.release.value = 0.15;
    this.water.connect(glue).connect(limit).connect(this.out).connect(ctx.destination);

    const bus = (level: number) => {
      const g = ctx.createGain();
      g.gain.value = level;
      g.connect(this.water);
      return g;
    };
    this.ambience = bus(1);
    this.music = bus(0);
    this.sfx = bus(0.9);

    // Reverb: a long, dark, stereo-decorrelated tail with a little pre-delay.
    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(6.5);
    const pre = ctx.createDelay(0.1);
    pre.delayTime.value = 0.035;
    this.reverbSend = ctx.createGain();
    this.reverbSend.connect(pre).connect(reverb);
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    reverb.connect(wet).connect(this.water);

    // Echo: ping-pong across the stereo field, each repeat darker, like sonar off distant rock.
    this.echoSend = ctx.createGain();
    const dl = ctx.createDelay(2), dr = ctx.createDelay(2);
    dl.delayTime.value = STEP * 3;
    dr.delayTime.value = STEP * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    const dark = ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 2200;
    const merge = ctx.createChannelMerger(2);
    this.echoSend.connect(dl);
    dl.connect(merge, 0, 0);
    dl.connect(dr);
    dr.connect(merge, 0, 1);
    dr.connect(dark).connect(fb).connect(dl);
    const echoOut = ctx.createGain();
    echoOut.gain.value = 0.5;
    merge.connect(echoOut);
    echoOut.connect(this.water);
    echoOut.connect(this.reverbSend);

    this.white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;

    this.buildBed();
    this.buildPad();
    this.nextChordAt = ctx.currentTime + CHORD_SECONDS;
    this.nextCallAt = ctx.currentTime + 30;
  }

  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // The tail darkens as it decays: a one-pole low-pass whose cutoff falls over time.
        lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.44 * t);
        data[i] = lp * Math.pow(1 - t, 3) * (i < 300 ? i / 300 : 1);
      }
    }
    return ir;
  }

  /** Deep-water pressure: brown noise, low-passed, slowly breathing. */
  private buildBed() {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b = 0;
      for (let i = 0; i < len; i++) {
        b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = b * 3.5;
      }
      // Crossfade the loop point.
      for (let i = 0; i < 2000; i++) d[len - 2000 + i] = d[len - 2000 + i] * (1 - i / 2000) + d[i] * (i / 2000);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = 2000 / ctx.sampleRate;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 120;
    const g = ctx.createGain();
    g.gain.value = 0.15;
    src.connect(lp).connect(g).connect(this.ambience);
    src.start();
    this.lfo(0.031, 50, lp.frequency);
    this.lfo(0.047, 0.06, g.gain);
  }

  /** Five chord tones, two detuned saws each, spread across the stereo field, through one breathing filter. */
  private buildPad() {
    const ctx = this.ctx!;
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 850;
    this.musicFilter.Q.value = 0.9;
    this.lfo(0.04, 380, this.musicFilter.frequency);
    const level = ctx.createGain();
    level.gain.value = 0.05;
    this.musicFilter.connect(level);
    level.connect(this.music);
    const send = ctx.createGain();
    send.gain.value = 0.6;
    level.connect(send).connect(this.reverbSend);
    CHORDS[0].forEach((note, v) => {
      const pan = ctx.createStereoPanner();
      pan.pan.value = [0, -0.55, 0.55, -0.3, 0.35][v];
      const g = ctx.createGain();
      g.gain.value = v === 0 ? 0.9 : 0.55;
      g.connect(pan).connect(this.musicFilter);
      this.lfo(0.07 + v * 0.013, 0.18, g.gain); // each voice swells on its own
      this.pad.push(
        [-7, 7].map((cents) => {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.detune.value = cents + (Math.random() - 0.5) * 4;
          o.frequency.value = midiHz(note);
          o.connect(g);
          o.start();
          return o;
        }),
      );
    });
    // Shimmer: the top two chord tones two octaves up, almost all reverb.
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midiHz(CHORDS[0][3 + i] + 24);
      const g = ctx.createGain();
      g.gain.value = 0;
      this.lfo(0.05 + i * 0.021, 0.012, g.gain);
      o.connect(g).connect(this.reverbSend);
      o.start();
      this.shimmer.push(o);
    }
  }

  private lfo(rate: number, depth: number, param: AudioParam) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.value = rate;
    const g = ctx.createGain();
    g.gain.value = depth;
    o.connect(g).connect(param);
    o.start(ctx.currentTime + Math.random() * 3);
  }

  /** Call once a frame with the world's new events and a function placing a point relative to the view. */
  update(events: SimEvent[], place: (x: number, y: number) => Spot) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now >= this.nextChordAt) {
      this.chord = (this.chord + 1) % CHORDS.length;
      this.pad.forEach((pair, i) => pair.forEach((o) => o.frequency.setTargetAtTime(midiHz(CHORDS[this.chord][i]), now, 2.8)));
      this.shimmer.forEach((o, i) => o.frequency.setTargetAtTime(midiHz(CHORDS[this.chord][3 + i] + 24), now, 3.5));
      this.nextChordAt = now + CHORD_SECONDS;
    }
    if (now >= this.nextCallAt) {
      this.call();
      this.nextCallAt = now + 45 + Math.random() * 50;
    }
    // A note budget that refills over time keeps a busy sea musical, at any speed.
    this.budget = Math.min(5, this.budget + (now - this.lastTick) * 3);
    this.lastTick = now;
    const thin = 1 / Math.sqrt(this.speed);
    for (const e of events) {
      if (e.type === 'extinct') continue;
      const spot = place(e.x, e.y);
      if (e.type === 'species') {
        this.motif(e.hue, spot);
        continue;
      }
      const chance = (e.type === 'birth' ? 0.5 : e.type === 'kill' ? 0.8 : 0.12) * thin;
      if (this.budget < 1 || Math.random() > chance) continue;
      this.budget -= 1;
      if (e.type === 'kill') this.thud(spot);
      else if (e.type === 'birth') this.pluck(this.note(e.hue, 2), this.quantise(now), spot, 0.11);
      else this.pluck(this.note(e.hue, 0), this.quantise(now), spot, 0.05);
    }
    for (const k of this.slots.keys()) if (k < now - 1) this.slots.delete(k);
  }

  /** The next free eighth-note slot (at most two notes share one). */
  private quantise(now: number) {
    let t = Math.ceil((now + 0.02) / STEP) * STEP;
    while ((this.slots.get(t) ?? 0) >= 2) t += STEP;
    this.slots.set(t, (this.slots.get(t) ?? 0) + 1);
    return t;
  }

  /** A species' colour picks a tone of the current chord, so each lineage keeps its own voice. */
  private note(hue: number, octave: number) {
    const tones = CHORDS[this.chord];
    const i = Math.floor(hue * tones.length * 1.999);
    const tone = tones[1 + (i % (tones.length - 1))];
    return midiHz(tone + 12 * (octave + Math.floor(i / tones.length)));
  }

  /** A voice placed in the sea: panned, quieter and duller with distance. */
  private place(spot: Spot, level: number) {
    const ctx = this.ctx!;
    const pan = ctx.createStereoPanner();
    pan.pan.value = spot.pan * 0.85;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600 + 7000 * (1 - Math.min(1, spot.dist)) ** 2;
    const g = ctx.createGain();
    g.gain.value = level * (1 - 0.65 * Math.min(1, spot.dist));
    g.connect(lp).connect(pan);
    pan.connect(this.sfx);
    const send = ctx.createGain();
    send.gain.value = 0.35 + 0.5 * spot.dist; // far things are mostly reverb
    pan.connect(send).connect(this.reverbSend);
    return {input: g, pan};
  }

  /** Glassy FM pluck: an inharmonic modulator that dies away quickly leaves a pure, ringing tone. */
  private pluck(freq: number, t: number, spot: Spot, level: number, echo = 0.15) {
    const ctx = this.ctx!;
    const {input, pan} = this.place(spot, level);
    if (echo > 0) {
      const e = ctx.createGain();
      e.gain.value = echo;
      pan.connect(e).connect(this.echoSend);
    }
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const idx = ctx.createGain();
    const env = ctx.createGain();
    car.frequency.value = freq;
    mod.frequency.value = freq * 3.5;
    idx.gain.setValueAtTime(freq * 2.2, t);
    idx.gain.exponentialRampToValueAtTime(freq * 0.02, t + 0.35);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0008, t + 2.4);
    mod.connect(idx).connect(car.frequency);
    car.connect(env).connect(input);
    car.start(t);
    mod.start(t);
    car.stop(t + 2.5);
    mod.stop(t + 2.5);
  }

  /** A kill: a soft, deep thud and a burst of bubbles. */
  private thud(spot: Spot) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    const {input} = this.place(spot, 0.42);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(92, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
    o.connect(g).connect(input);
    o.start(t);
    o.stop(t + 0.8);
    this.bubbles(t + 0.03, spot, 4, 0.05);
  }

  /** Small rising blips: air escaping. */
  private bubbles(t: number, spot: Spot, n: number, level: number) {
    const ctx = this.ctx!;
    const {input} = this.place(spot, level);
    for (let i = 0; i < n; i++) {
      const at = t + Math.random() * 0.35;
      const f = 300 + Math.random() * 700;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * 2.2, at + 0.05);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(1, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
      o.connect(g).connect(input);
      o.start(at);
      o.stop(at + 0.08);
    }
  }

  private noiseBurst(dest: AudioNode, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, level: number, spot: Spot) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const pan = ctx.createStereoPanner();
    pan.pan.value = spot.pan;
    src.connect(f).connect(g).connect(pan).connect(dest);
    pan.connect(this.reverbSend);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  /** A new species: a rising phrase in the current chord, on the beat. */
  private motif(hue: number, spot: Spot) {
    const ctx = this.ctx!;
    let t = this.quantise(ctx.currentTime);
    const tones = CHORDS[this.chord];
    const start = Math.floor(hue * 3);
    for (let i = 0; i < 4; i++) {
      this.pluck(midiHz(tones[1 + ((start + i) % 4)] + 24 + (start + i >= 4 ? 12 : 0)), t, {pan: spot.pan, dist: spot.dist * 0.5}, 0.09, 0.3);
      t += STEP;
    }
    // The pad brightens for a moment in answer.
    this.musicFilter.frequency.setTargetAtTime(1600, ctx.currentTime, 0.4);
    this.musicFilter.frequency.setTargetAtTime(850, ctx.currentTime + 1.6, 2);
  }

  /** You picked a creature: a sonar ping and its echoes. */
  ping(pan: number) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + 0.01;
    const {input, pan: p} = this.place({pan, dist: 0.2}, 0.11);
    const e = ctx.createGain();
    e.gain.value = 0.9;
    p.connect(e).connect(this.echoSend);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(1568, t);
    o.frequency.exponentialRampToValueAtTime(1500, t + 1.2);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    o.connect(g).connect(input);
    o.start(t);
    o.stop(t + 1.4);
  }

  /** You fed the sea: a handful of bubbles and a note from the chord. */
  feed(pan: number) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + 0.01;
    this.bubbles(t, {pan, dist: 0.2}, 7, 0.06);
    this.pluck(this.note(Math.random(), 2), this.quantise(t), {pan, dist: 0.3}, 0.06, 0.25);
  }

  /** Something large and far away, calling. */
  private call() {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    const dur = 4 + Math.random() * 2.5;
    const f = 140 + Math.random() * 80;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(lp).connect(pan);
    pan.connect(this.ambience);
    const send = ctx.createGain();
    send.gain.value = 2.2;
    pan.connect(send).connect(this.reverbSend);
    for (const [ratio, amp] of [[1, 1], [2.01, 0.35]]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      const og = ctx.createGain();
      og.gain.value = amp;
      o.frequency.setValueAtTime(f * ratio, t);
      o.frequency.linearRampToValueAtTime(f * 1.45 * ratio, t + dur * 0.4);
      o.frequency.linearRampToValueAtTime(f * 0.8 * ratio, t + dur);
      const vib = ctx.createOscillator();
      const vg = ctx.createGain();
      vib.frequency.value = 4.5;
      vg.gain.value = f * ratio * 0.008;
      vib.connect(vg).connect(o.frequency);
      o.connect(og).connect(g);
      o.start(t);
      vib.start(t);
      o.stop(t + dur + 0.1);
      vib.stop(t + dur + 0.1);
    }
  }
}

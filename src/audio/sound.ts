/**
 * Glossa's sound: everything is synthesised with WebAudio, no audio files.
 *
 * Character: calm, tactile, papery and woody, a little magical. A pen on paper, wooden tiles on a
 * desk, small glass chimes, a quiet room.
 *
 * Signal flow (gains are linear):
 *
 *   ui bus ──────┬──────────────────────────────┐
 *                └─ send ─┐                     │
 *   music bus ───┬────────┼─────────────────────┤
 *                └─ send ─┤                     ├─> master (mute fade) ─> glue compressor
 *                         └─> room reverb ──────┤        ─> peak limiter ─> safety soft-clip ─> out
 *   ambience bus ───────────────────────────────┘
 *
 * - ui: pen strokes, select ticks, place tocks, refusals, page turns.
 * - music: chimes, the solve cadence and the language's voice.
 * - ambience: the optional room-tone drone (off by default).
 *
 * Every gain change is ramped (no clicks), repeated sounds vary slightly in pitch and level, and a
 * voice budget plus per-sound rate limits keep rapid taps from stacking into noise. If WebAudio is
 * missing or fails, every method is a safe no-op.
 */
import {Rng} from '../core/rng';

export interface Sound {
  /** Call from a user gesture (pointerdown/keydown); creates or resumes the AudioContext. Cheap to call again. */
  unlock(): Promise<void>;
  /** Master mute with a short fade. */
  setEnabled(on: boolean): void;
  readonly enabled: boolean;
  /** Picks this language's tuning: chime scale and key, voice pitch, timbre and contour. */
  setLanguageKey(seed: number): void;
  /** Pen scratch while a glyph draws (filtered noise, gentle). */
  stroke(durationMs: number): void;
  /** Soft tick when selecting a glyph. */
  select(): void;
  /** Wooden tock when placing a tile or assigning. */
  place(): void;
  /** The n-th glyph deciphered (1-based): a glass chime climbing the language's pentatonic scale. */
  decipher(n: number): void;
  /** A guess refused: a soft, low two-note "hm-mm", not punishing. */
  refuse(): void;
  /** A page turn / breath, with a faint glint. */
  hint(): void;
  /** A short cadence when the puzzle is solved. */
  solve(): void;
  /**
   * The language speaks: a breathy, vowel-coloured synthetic voice, one note per syllable.
   * Resolves when the utterance has finished (immediately when audio is unavailable or muted).
   */
  speak(syllables: string[], gapMs?: number): Promise<void>;
  /** A very quiet room-tone drone in the language's key. Off by default. */
  setAmbience(on: boolean): void;
}

export type CreateSoundOptions = {
  /** Override how the AudioContext is made (tests). Return null or throw to simulate no audio. */
  contextFactory?: () => AudioContext | null;
};

// ---------------------------------------------------------------------------------------------
// Pure tuning helpers (exported for tests)

/** Pentatonic scales as semitone offsets. All contain the fifth (7) at index 3, which the cadence uses. */
export const SCALES: readonly (readonly number[])[] = [
  [0, 2, 4, 7, 9], // major pentatonic: open, bright
  [0, 3, 5, 7, 10], // minor pentatonic: earthy
  [0, 2, 5, 7, 9], // yo: airy, folk
  [0, 2, 5, 7, 10], // suspended ("Egyptian"): ancient, unresolved
  [0, 4, 5, 7, 11], // ryukyu: glassy, a little magical
];

export type Contour = 'fall' | 'risefall' | 'tonal';

export type Tuning = {
  /** MIDI note of the chime scale's root (E4..B4). */
  rootMidi: number;
  scale: readonly number[];
  /** MIDI note of the voice's speaking pitch (G2..A3). */
  voiceMidi: number;
  /** Multiplies the vowel formants: a smaller or larger vocal tract. */
  formantScale: number;
  /** Breath noise level relative to the buzz, 0..1. */
  breath: number;
  contour: Contour;
  /** For tonal languages: the pitch offsets (semitones) syllables are assigned among. */
  tones: readonly number[];
  /** Base syllable length in ms. */
  syllableMs: number;
};

export const languageTuning = (seed: number): Tuning => {
  const r = new Rng((seed ^ 0x51ab1e5) >>> 0);
  const rootMidi = r.int(64, 71);
  const scale = r.pick(SCALES);
  const voiceMidi = r.int(43, 57);
  // Higher voices tend to come with smaller vocal tracts, so formants rise with pitch.
  const formantScale = 0.94 + ((voiceMidi - 43) / 14) * 0.14 + r.range(-0.03, 0.03);
  const contour = r.pick<Contour>(['fall', 'risefall', 'tonal']);
  const tones = r.pick([
    [0, 3, -2],
    [0, 4, -3],
    [0, 2, 5, -2],
  ]);
  return {rootMidi, scale, voiceMidi, formantScale, breath: r.range(0.22, 0.5), contour, tones, syllableMs: r.int(170, 230)};
};

/** Semitone offset of scale step k (k may exceed the octave or be negative). */
export const scaleStep = (scale: readonly number[], k: number): number => {
  const n = scale.length;
  return scale[((k % n) + n) % n] + 12 * Math.floor(k / n);
};

/**
 * Scale step for the n-th deciphered glyph (1-based). Climbs two octaves (11 notes), then keeps
 * rising and falling within the top octave so long puzzles never reach shrill heights.
 */
export const decipherStep = (n: number): number => {
  const i = Math.max(0, Math.floor(n) - 1);
  return i <= 10 ? i : 6 + ((i - 11) % 5);
};

export const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'ə';

/** Formant centre frequencies (Hz) for a neutral adult voice: F1, F2, F3. */
export const FORMANTS: Record<Vowel, readonly [number, number, number]> = {
  a: [780, 1220, 2500],
  e: [470, 1900, 2550],
  i: [300, 2250, 2950],
  o: [480, 860, 2450],
  u: [330, 800, 2300],
  ə: [500, 1450, 2450],
};

export type SyllableShape = {
  onset: string;
  vowel: Vowel;
  /** A second vowel in the nucleus ("ai", "ou"), glided into. */
  glide: Vowel | null;
  coda: string;
  /** An acute/grave/circumflex accent, or a doubled vowel, marks stress. */
  stressed: boolean;
};

const VOWELS = 'aeiouy';

/** Parses a romanised syllable like "vé", "thi", "kai", "-n" into onset, nucleus and coda. */
export const parseSyllable = (syllable: string): SyllableShape => {
  const decomposed = syllable.normalize('NFD').toLowerCase();
  const stressed = /[̀-̂]/.test(decomposed);
  const s = decomposed.replace(/[^a-z]/g, '');
  let i = 0;
  while (i < s.length && !VOWELS.includes(s[i])) i++;
  const onset = s.slice(0, i);
  if (i >= s.length) return {onset: '', vowel: 'ə', glide: null, coda: onset, stressed};
  let j = i;
  while (j < s.length && VOWELS.includes(s[j])) j++;
  const nucleus = s.slice(i, j).replace(/y/g, 'i') as string;
  const v1 = nucleus[0] as Vowel;
  const v2 = nucleus.length > 1 && nucleus[1] !== nucleus[0] ? (nucleus[1] as Vowel) : null;
  return {onset, vowel: v1, glide: v2, coda: s.slice(j), stressed: stressed || (nucleus.length > 1 && v2 === null)};
};

/** A stable small hash of a syllable, for tonal languages (same syllable, same tone). */
const syllableHash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Pitch offsets in semitones for each syllable of an utterance, from the language's contour. */
export const pitchContour = (tuning: Tuning, shapes: SyllableShape[], words: string[]): number[] => {
  const n = shapes.length;
  return shapes.map((sh, k) => {
    const pos = n > 1 ? k / (n - 1) : 0;
    let semis = -3 * pos; // declination: a statement drifts down
    if (tuning.contour === 'risefall') semis += 2.5 * Math.sin(Math.PI * Math.min(1, pos * 1.4));
    if (tuning.contour === 'tonal') semis += tuning.tones[syllableHash(words[k]) % tuning.tones.length];
    if (tuning.contour === 'fall' && k === 0) semis += 1.5;
    if (sh.stressed) semis += 2;
    if (k === n - 1 && n > 1) semis -= 1.5; // final lowering
    return semis;
  });
};

// ---------------------------------------------------------------------------------------------
// Engine

const MAX_VOICES = 14; // concurrent sound events across all kinds
const SILENT = 0.0001;

/** Random factor for a pitch offset of up to ±semis semitones. */
const vary = (semis: number) => Math.pow(2, ((Math.random() * 2 - 1) * semis) / 12);
/** Random gain factor of up to ±db decibels. */
const varyDb = (db: number) => Math.pow(10, ((Math.random() * 2 - 1) * db) / 20);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

type Graph = {
  ctx: AudioContext;
  master: GainNode;
  ui: GainNode;
  music: GainNode;
  ambience: GainNode;
  noise: AudioBuffer;
  glottal: PeriodicWave | null;
};

/** One sound event: owns an output gain and its sources, and tears itself down when they end. */
class Voice {
  readonly out: GainNode;
  private last: AudioScheduledSourceNode | null = null;
  private lastEnd = 0;
  constructor(
    private g: Graph,
    bus: AudioNode,
    gain = 1,
  ) {
    this.out = g.ctx.createGain();
    this.out.gain.value = gain;
    this.out.connect(bus);
  }
  private track(src: AudioScheduledSourceNode, start: number, end: number, offset?: number) {
    if (offset === undefined) src.start(start);
    else (src as AudioBufferSourceNode).start(start, offset);
    src.stop(end);
    // The source that ends last tears the event down, so finished sounds leave no nodes behind.
    if (end >= this.lastEnd) {
      if (this.last) this.last.onended = null;
      this.last = src;
      this.lastEnd = end;
      src.onended = () => this.out.disconnect();
    }
  }
  osc(type: OscillatorType, freq: number, start: number, end: number, dest: AudioNode) {
    const o = this.g.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(dest);
    this.track(o, start, end);
    return o;
  }
  noise(start: number, end: number, dest: AudioNode) {
    const src = this.g.ctx.createBufferSource();
    src.buffer = this.g.noise;
    src.loop = true;
    src.connect(dest);
    // A random offset into the loop so consecutive noises never repeat the same grain.
    this.track(src, start, end, Math.random() * Math.max(0, this.g.noise.duration - 0.05));
    return src;
  }
  gain(value: number, dest: AudioNode | AudioParam) {
    const g = this.g.ctx.createGain();
    g.gain.value = value;
    if ('connect' in dest) g.connect(dest);
    else g.connect(dest); // an AudioParam: modulation
    return g;
  }
  filter(type: BiquadFilterType, freq: number, q: number, dest: AudioNode) {
    const f = this.g.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(dest);
    return f;
  }
  /** A gain with a click-free percussive envelope; returns the gain node and the envelope's end. */
  env(dest: AudioNode, t: number, attack: number, peak: number, decay: number): [GainNode, number] {
    const g = this.g.ctx.createGain();
    g.gain.value = 0;
    perc(g.gain, t, attack, peak, decay);
    g.connect(dest);
    return [g, t + attack + decay + 0.02];
  }
}

/** Percussive envelope: 0 → peak (linear) → exponential decay → 0. Starts and ends at silence. */
const perc = (p: AudioParam, t: number, attack: number, peak: number, decay: number) => {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.exponentialRampToValueAtTime(Math.max(SILENT, peak * 0.001), t + attack + decay);
  p.linearRampToValueAtTime(0, t + attack + decay + 0.015);
};

/** A short, dark "quiet room" impulse response: decaying noise that loses its highs as it fades. */
const roomImpulse = (ctx: AudioContext, seconds: number) => {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const ir = ctx.createBuffer(2, len, rate);
  const r = new Rng(0x700d);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      // One-pole lowpass whose cutoff falls over time: early reflections bright, tail dark.
      const a = clamp(0.55 - t * 0.6, 0.06, 0.55);
      lp += a * (r.range(-1, 1) - lp);
      const pre = t < 0.012 ? t / 0.012 : 1; // short predelay fade-in
      d[i] = lp * pre * Math.exp(-t * 5.2);
    }
  }
  return ir;
};

const makeGraph = (ctx: AudioContext, enabled: boolean): Graph => {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(enabled ? 1 : 0, now);

  // Glue: gentle, slow compression that only touches the loudest moments (stacked chimes).
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -12;
  glue.knee.value = 12;
  glue.ratio.value = 2;
  glue.attack.value = 0.012;
  glue.release.value = 0.25;
  // Peak limiter. Chromium's compressor has ~6 ms look-ahead, and adds make-up gain, which the trim takes back.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.1;
  const trim = ctx.createGain();
  trim.gain.value = 0.6;
  // Safety: a soft clip that is linear to 0.6 and saturates smoothly to 0.89 (-1 dBFS), never beyond.
  const safety = ctx.createWaveShaper();
  const n = 1025;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const ax = Math.abs(x);
    const y = ax <= 0.6 ? ax : 0.6 + 0.29 * Math.tanh((ax - 0.6) / 0.29);
    curve[i] = Math.sign(x) * y;
  }
  safety.curve = curve;
  safety.oversample = '2x';
  master.connect(glue);
  glue.connect(limiter);
  limiter.connect(trim);
  trim.connect(safety);
  safety.connect(ctx.destination);

  const reverb = ctx.createConvolver();
  reverb.buffer = roomImpulse(ctx, 1.4);
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.55;
  reverb.connect(reverbReturn);
  reverbReturn.connect(master);

  const bus = (gain: number, send: number) => {
    const b = ctx.createGain();
    b.gain.value = gain;
    b.connect(master);
    if (send > 0) {
      const s = ctx.createGain();
      s.gain.value = send;
      b.connect(s);
      s.connect(reverb);
    }
    return b;
  };
  const ui = bus(0.8, 0.12);
  const music = bus(0.75, 0.35);
  const ambience = bus(0.5, 0);

  // Two seconds of white noise, shared by every noisy sound.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  const r = new Rng(0xbeef);
  for (let i = 0; i < d.length; i++) d[i] = r.range(-1, 1);

  // A soft glottal buzz: harmonics falling at about -10 dB per octave (gentler than a sawtooth).
  let glottal: PeriodicWave | null = null;
  try {
    const H = 48;
    const real = new Float32Array(H);
    const imag = new Float32Array(H);
    for (let h = 1; h < H; h++) imag[h] = Math.pow(h, -1.7);
    glottal = ctx.createPeriodicWave(real, imag);
  } catch {
    glottal = null;
  }
  return {ctx, master, ui, music, ambience, noise, glottal};
};

type AudioCtor = new (opts?: AudioContextOptions) => AudioContext;

const defaultFactory = (): AudioContext | null => {
  const g = globalThis as unknown as {AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor};
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  return Ctor ? new Ctor({latencyHint: 'interactive'}) : null;
};

export function createSound(options: CreateSoundOptions = {}): Sound {
  const factory = options.contextFactory ?? defaultFactory;
  let graph: Graph | null = null;
  let failed = false;
  let enabled = true;
  let tuning = languageTuning(1);
  let ambienceOn = false;
  let drone: {stop: (t: number) => void; retune: (t: Tuning) => void} | null = null;
  let speech: {out: GainNode; resolve: () => void; timer: ReturnType<typeof setTimeout>} | null = null;

  const live: number[] = []; // end times of sounding events (the voice budget)
  const lastAt: Record<string, number> = {};
  let strokeEnds: number[] = [];
  let lastChimeAt = -1;
  let lastTockVariant = -1;

  /** The graph if a sound may play right now, else null (no audio, muted, or not yet unlocked). */
  const ready = (): Graph | null => {
    if (!graph || !enabled) return null;
    if (graph.ctx.state !== 'running') return null;
    return graph;
  };

  /** Claims a slot in the voice budget, rate-limits by kind; false means "skip this one". */
  const admit = (g: Graph, kind: string, minGap: number, duration: number): boolean => {
    const now = g.ctx.currentTime;
    for (let i = live.length - 1; i >= 0; i--) if (live[i] <= now) live.splice(i, 1);
    if (live.length >= MAX_VOICES) return false;
    if (now - (lastAt[kind] ?? -Infinity) < minGap) return false;
    lastAt[kind] = now;
    live.push(now + duration);
    return true;
  };

  /** Never throw into game code: audio is decoration. */
  const safe =
    <A extends unknown[]>(fn: (...a: A) => void) =>
    (...a: A) => {
      try {
        fn(...a);
      } catch {
        /* audio must never break the game */
      }
    };

  // A glass chime: inharmonic partials of a free bar, a slow beating twin for shimmer, a felt mallet.
  const chime = (v: Voice, freq: number, t: number, peak: number, decayScale = 1): number => {
    const RATIOS = [1, 2.756, 5.404, 8.933];
    const AMPS = [1, 0.26, 0.07, 0.025];
    const DECAYS = [2.4, 1.0, 0.45, 0.2];
    const tone = v.filter('lowpass', 7000, 0.5, v.out);
    const shorten = Math.pow(440 / freq, 0.3) * decayScale;
    let end = t;
    RATIOS.forEach((ratio, k) => {
      const f = freq * ratio;
      if (f > 8500) return; // keep the top end soft
      const [eg, e] = v.env(tone, t, 0.004, peak * AMPS[k], DECAYS[k] * shorten);
      v.osc('sine', f, t, e, eg);
      if (k === 0) {
        // A detuned twin beats slowly against the fundamental: the shimmer of real glass.
        const [eg2, e2] = v.env(tone, t, 0.004, peak * 0.45, DECAYS[0] * shorten * 0.8);
        v.osc('sine', f + 1.3, t, e2, eg2);
      }
      end = Math.max(end, e);
    });
    const [mg, me] = v.env(tone, t, 0.001, peak * 0.12, 0.012);
    v.noise(t, me, v.filter('bandpass', Math.min(5000, freq * 3), 1.5, mg));
    return end;
  };

  const noteHz = (step: number, octave = 0) => midiToHz(tuning.rootMidi + scaleStep(tuning.scale, step) + 12 * octave);

  const startDrone = (g: Graph) => {
    const ctx = g.ctx;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.11, t + 5);
    out.connect(g.ambience);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.4;
    lp.connect(out);
    // Slow breathing of the filter so the drone is alive but never moves noticeably.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 90;
    lfo.connect(lfoAmt);
    lfoAmt.connect(lp.frequency);
    const root = ctx.createOscillator();
    const fifth = ctx.createOscillator();
    root.type = 'triangle';
    fifth.type = 'sine';
    const rootGain = ctx.createGain();
    rootGain.gain.value = 0.5;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.22;
    root.connect(rootGain);
    rootGain.connect(lp);
    fifth.connect(fifthGain);
    fifthGain.connect(lp);
    const tune = (tu: Tuning, at: number) => {
      root.frequency.setTargetAtTime(midiToHz(tu.rootMidi - 24), at, 0.8);
      fifth.frequency.setTargetAtTime(midiToHz(tu.rootMidi - 24 + 7) * 1.002, at, 0.8);
    };
    root.frequency.value = midiToHz(tuning.rootMidi - 24);
    fifth.frequency.value = midiToHz(tuning.rootMidi - 24 + 7) * 1.002;
    // Room tone: very low, dark noise.
    const room = ctx.createBufferSource();
    room.buffer = g.noise;
    room.loop = true;
    const roomLp = ctx.createBiquadFilter();
    roomLp.type = 'lowpass';
    roomLp.frequency.value = 260;
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.12;
    room.connect(roomLp);
    roomLp.connect(roomGain);
    roomGain.connect(out);
    const srcs = [lfo, root, fifth, room];
    srcs.forEach((s) => s.start(t));
    return {
      retune: (tu: Tuning) => tune(tu, ctx.currentTime),
      stop: (at: number) => {
        out.gain.cancelScheduledValues(at);
        out.gain.setValueAtTime(out.gain.value, at);
        out.gain.linearRampToValueAtTime(0, at + 2.5);
        srcs.forEach((s) => s.stop(at + 2.6));
        room.onended = () => out.disconnect();
      },
    };
  };

  const syncAmbience = () => {
    const g = graph && graph.ctx.state === 'running' ? graph : null;
    if (!g) return;
    if (ambienceOn && !drone) drone = startDrone(g);
    else if (!ambienceOn && drone) {
      drone.stop(g.ctx.currentTime);
      drone = null;
    }
  };

  const stopSpeech = () => {
    if (!speech || !graph) return;
    const {out, resolve, timer} = speech;
    const t = graph.ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(0, t + 0.06);
    clearTimeout(timer);
    speech = null;
    resolve();
  };

  const onVisible = () => {
    if (typeof document === 'undefined' || document.visibilityState !== 'visible' || !graph) return;
    if (graph.ctx.state !== 'running') graph.ctx.resume().then(syncAmbience, () => {});
  };

  const sound: Sound = {
    get enabled() {
      return enabled;
    },

    async unlock() {
      if (failed) return;
      try {
        if (!graph) {
          const ctx = factory();
          if (!ctx) {
            failed = true;
            return;
          }
          graph = makeGraph(ctx, enabled);
          if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
        }
        if (graph.ctx.state !== 'running') {
          // Some browsers leave resume() pending forever when not allowed; never hang the caller.
          await Promise.race([graph.ctx.resume(), new Promise((r) => setTimeout(r, 400))]);
        }
        syncAmbience();
      } catch {
        if (!graph) failed = true;
      }
    },

    setEnabled(on: boolean) {
      enabled = on;
      if (!graph) return;
      try {
        const p = graph.master.gain;
        const t = graph.ctx.currentTime;
        p.cancelScheduledValues(t);
        p.setTargetAtTime(on ? 1 : 0, t, 0.04);
        if (!on) stopSpeech();
      } catch {
        /* ignore */
      }
    },

    setLanguageKey(seed: number) {
      tuning = languageTuning(seed);
      if (drone) safe(() => drone!.retune(tuning))();
    },

    setAmbience(on: boolean) {
      ambienceOn = on;
      safe(syncAmbience)();
    },

    stroke: safe((durationMs: number) => {
      const g = ready();
      if (!g) return;
      const dur = clamp(Number.isFinite(durationMs) ? durationMs : 0, 30, 4000) / 1000;
      const now = g.ctx.currentTime;
      strokeEnds = strokeEnds.filter((e) => e > now);
      if (strokeEnds.length >= 2) return; // several glyphs drawing at once still sound like one pen
      if (!admit(g, 'stroke', 0.02, dur + 0.1)) return;
      strokeEnds.push(now + dur);
      const v = new Voice(g, g.ui, 0.27 * varyDb(1.5));
      const t = now + 0.005;
      const end = t + dur + 0.08;
      // Paper grain: noise through a band around 2-3 kHz, its loudness wobbling irregularly.
      const amp = v.gain(0, v.filter('lowpass', 4200, 0.6, v.filter('lowpass', 4200, 0.6, v.out))); // 24 dB/oct: no hiss
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.5, t + 0.018);
      amp.gain.setValueAtTime(0.5, t + dur);
      amp.gain.linearRampToValueAtTime(0, t + dur + 0.06);
      const grain = v.gain(0.7, amp);
      const bp = v.filter('bandpass', 2100 * vary(2), 0.9, grain);
      bp.frequency.setValueAtTime(bp.frequency.value, t);
      bp.frequency.linearRampToValueAtTime(bp.frequency.value * vary(4), t + dur);
      v.noise(t, end, bp);
      // The wobble: very low-passed noise added to the grain gain, so the scratch has a texture.
      const wobble = v.gain(9, grain.gain);
      v.noise(t, end, v.filter('lowpass', 28, 0.7, wobble));
      // A faint, low body: the pen's pressure on the desk.
      const body = v.gain(0.25, amp);
      v.noise(t, end, v.filter('bandpass', 650, 0.8, body));
    }),

    select: safe(() => {
      const g = ready();
      if (!g || !admit(g, 'select', 0.03, 0.08)) return;
      const v = new Voice(g, g.ui, 0.9 * varyDb(2));
      const t = g.ctx.currentTime + 0.003;
      const f = 1250 * vary(1.5);
      // A small soft knock: a damped sine with a breath of paper noise.
      const [s1, e1] = v.env(v.out, t, 0.0015, 0.32, 0.035);
      const o = v.osc('sine', f, t, e1, s1);
      o.frequency.setValueAtTime(f * 1.06, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
      const [s2, e2] = v.env(v.out, t, 0.0015, 0.06, 0.02);
      v.osc('sine', f * 2.31, t, e2, s2);
      const [n1, e3] = v.env(v.out, t, 0.001, 0.22, 0.012);
      v.noise(t, e3, v.filter('bandpass', 2600, 1.8, n1));
    }),

    place: safe(() => {
      const g = ready();
      if (!g || !admit(g, 'place', 0.035, 0.15)) return;
      // Four wooden tiles; never the same one twice in a row.
      const VARIANTS = [392, 430, 466, 512];
      let k = Math.floor(Math.random() * VARIANTS.length);
      if (k === lastTockVariant) k = (k + 1) % VARIANTS.length;
      lastTockVariant = k;
      const f = VARIANTS[k] * vary(0.4);
      const v = new Voice(g, g.ui, 1.05 * varyDb(1.5));
      const t = g.ctx.currentTime + 0.003;
      const lp = v.filter('lowpass', 4200, 0.6, v.out);
      // Wood-block modes (roughly a free bar's), each damped faster than the last.
      const MODES: [number, number, number][] = [
        [1, 0.5, 0.085],
        [2.32, 0.16, 0.04],
        [4.25, 0.05, 0.018],
      ];
      for (const [ratio, amp, decay] of MODES) {
        const [eg, e] = v.env(lp, t, 0.0015, amp, decay);
        const o = v.osc('sine', f * ratio, t, e, eg);
        o.frequency.setValueAtTime(f * ratio * 1.03, t);
        o.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.012);
      }
      const [th, te] = v.env(lp, t, 0.002, 0.3, 0.05);
      v.osc('sine', 150 * vary(1), t, te, th);
      const [ng, ne] = v.env(lp, t, 0.001, 0.25, 0.008);
      v.noise(t, ne, v.filter('bandpass', 1700, 1.2, ng));
    }),

    decipher: safe((n: number) => {
      const g = ready();
      if (!g) return;
      const now = g.ctx.currentTime;
      // A burst of deciphers (an applied hint) becomes a quick arpeggio, not a cluster.
      const t = Math.max(now + 0.005, lastChimeAt + 0.09);
      if (t - now > 0.6) return;
      if (!admit(g, 'decipher', 0, t - now + 2.5)) return;
      lastChimeAt = t;
      const step = decipherStep(n);
      const v = new Voice(g, g.music, 0.47 * varyDb(1) * (1 - step * 0.025));
      chime(v, noteHz(step), t, 0.6);
      // A soft octave-below sine warms the glass without adding brightness.
      const [wg, we] = v.env(v.out, t, 0.01, 0.12, 1.2);
      v.osc('sine', noteHz(step, -1), t, we, wg);
    }),

    refuse: safe(() => {
      const g = ready();
      if (!g || !admit(g, 'refuse', 0.25, 0.8)) return;
      const v = new Voice(g, g.ui, 0.73);
      const t = g.ctx.currentTime + 0.005;
      const lp = v.filter('lowpass', 850, 0.4, v.out);
      // "Hm-mm": the root, then the scale step below it. Felt on wood, not a buzzer.
      const notes: [number, number, number, number][] = [
        [noteHz(0, -1), 0, 0.42, 0.32],
        [noteHz(-1, -1), 0.13, 0.34, 0.45],
      ];
      for (const [f, dt, peak, decay] of notes) {
        const [eg, e] = v.env(lp, t + dt, 0.018, peak, decay);
        const o = v.osc('triangle', f, t + dt, e, eg);
        o.frequency.setValueAtTime(f, t + dt);
        o.frequency.linearRampToValueAtTime(f * 0.988, t + dt + decay); // a slight sag
        const [sg, se] = v.env(lp, t + dt, 0.018, peak * 0.6, decay * 1.2);
        v.osc('sine', f / 2, t + dt, se, sg);
      }
      const [ng, ne] = v.env(lp, t, 0.002, 0.25, 0.03);
      v.noise(t, ne, v.filter('lowpass', 380, 0.7, ng));
    }),

    hint: safe(() => {
      const g = ready();
      if (!g || !admit(g, 'hint', 0.3, 0.8)) return;
      const v = new Voice(g, g.ui, 1.0 * varyDb(1));
      const t = g.ctx.currentTime + 0.005;
      const dur = 0.5;
      // A page lifting and settling: a band of noise that swells and sweeps up then back.
      const amp = v.gain(0, v.filter('lowpass', 3600, 0.5, v.out));
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.3, t + 0.16);
      amp.gain.setTargetAtTime(0, t + 0.2, 0.08);
      amp.gain.setValueAtTime(0, t + dur);
      const flutter = v.gain(0.75, amp);
      const bp = v.filter('bandpass', 500, 0.7, flutter);
      bp.frequency.setValueAtTime(500, t);
      bp.frequency.exponentialRampToValueAtTime(1900, t + 0.18);
      bp.frequency.exponentialRampToValueAtTime(800, t + dur);
      v.noise(t, t + dur + 0.02, bp);
      const flick = v.gain(0.3, flutter.gain);
      v.osc('sine', 17, t, t + dur, flick);
      // A faint glint: the magic of the hint, far in the background.
      const chimeV = new Voice(g, g.music, 0.07);
      chime(chimeV, noteHz(7), t + 0.17, 0.6, 0.6);
    }),

    solve: safe(() => {
      const g = ready();
      if (!g || !admit(g, 'solve', 1, 3.5)) return;
      const v = new Voice(g, g.music, 0.4);
      const t = g.ctx.currentTime + 0.02;
      // Two rolled chords: a suspended one from the scale, resolving to the tonic with its fifth.
      const A = [1, 4, 6];
      const B = [0, 3, 5, 8];
      A.forEach((s, i) => chime(v, noteHz(s), t + i * 0.05, 0.5, 0.6));
      B.forEach((s, i) => chime(v, noteHz(s), t + 0.42 + i * 0.06, 0.55 - i * 0.06, 1.1));
      // A warm, low pad beneath the resolution.
      const pad = v.filter('lowpass', 700, 0.5, v.out);
      for (const [semis, amp] of [
        [-12, 0.32],
        [-5, 0.18],
      ] as const) {
        const pg = v.gain(0, pad);
        const t0 = t + 0.42;
        pg.gain.setValueAtTime(0, t0);
        pg.gain.linearRampToValueAtTime(amp, t0 + 0.3);
        pg.gain.setTargetAtTime(0, t0 + 0.5, 0.6);
        pg.gain.setValueAtTime(0, t0 + 3);
        v.osc('triangle', midiToHz(tuning.rootMidi + semis), t0, t0 + 3, pg);
      }
    }),

    speak(syllables: string[], gapMs = 70): Promise<void> {
      return new Promise<void>((resolve) => {
        try {
          const g = ready();
          const sylls = (syllables ?? []).filter((s) => typeof s === 'string' && s.length > 0).slice(0, 40);
          if (!g || sylls.length === 0) return resolve();
          stopSpeech();
          const ctx = g.ctx;
          const tu = tuning;
          const shapes = sylls.map(parseSyllable);
          const contour = pitchContour(tu, shapes, sylls);
          const gap = clamp(Number.isFinite(gapMs) ? gapMs : 70, 0, 600) / 1000;
          live.push(ctx.currentTime + 1); // counts once against the budget

          const v = new Voice(g, g.music, 0.31 * Math.pow(10, (-6 * (tu.voiceMidi - 43)) / 14 / 20)); // higher voices read louder
          const out = v.out;
          const t0 = ctx.currentTime + 0.05;

          // Source: a soft glottal buzz plus breath noise, both through three formant filters.
          const vca = v.gain(0, v.filter('lowpass', 3800, 0.5, out));
          const sum = v.gain(1, vca);
          const fmt = ([0, 1, 2] as const).map((k) => {
            const bw = [90, 110, 160][k];
            const f = v.filter('bandpass', FORMANTS.ə[k] * tu.formantScale, FORMANTS.ə[k] / bw, v.gain([1, 0.55, 0.22][k] * 9, sum));
            return f;
          });
          const buzzIn = v.gain(1, fmt[0]);
          buzzIn.connect(fmt[1]);
          buzzIn.connect(fmt[2]);
          const breathIn = v.gain(tu.breath * 1.4, fmt[0]);
          breathIn.connect(fmt[1]);
          breathIn.connect(fmt[2]);

          const lengths = shapes.map((sh) => {
            const base = tu.syllableMs / 1000;
            return base * (sh.stressed ? 1.25 : 1) * (sh.coda ? 1.15 : 1) * (sh.vowel === 'ə' ? 0.7 : 1);
          });
          const total = lengths.reduce((a, b) => a + b, 0) + gap * (sylls.length - 1);
          const end = t0 + total + 0.25;

          const buzz = ctx.createOscillator();
          if (g.glottal) buzz.setPeriodicWave(g.glottal);
          else buzz.type = 'triangle';
          const firstHz = midiToHz(tu.voiceMidi + contour[0]);
          buzz.frequency.value = firstHz;
          buzz.frequency.setValueAtTime(firstHz, t0);
          buzz.connect(buzzIn);
          buzz.start(t0);
          buzz.stop(end);
          v.noise(t0, end, breathIn);
          // Gentle vibrato.
          const vib = ctx.createOscillator();
          vib.frequency.value = 5.2;
          const vibAmt = v.gain(midiToHz(tu.voiceMidi) * 0.006, buzz.frequency);
          vib.connect(vibAmt);
          vib.start(t0);
          vib.stop(end);

          const setFormants = (vowel: Vowel, at: number, glideTo?: number) => {
            fmt.forEach((f, k) => {
              const hz = FORMANTS[vowel][k] * tu.formantScale;
              if (glideTo === undefined) f.frequency.setValueAtTime(hz, at);
              else f.frequency.linearRampToValueAtTime(hz, glideTo);
            });
          };

          let t = t0;
          shapes.forEach((sh, k) => {
            const len = lengths[k];
            const f0 = midiToHz(tu.voiceMidi + contour[k]);
            const peak = sh.stressed ? 1 : 0.8;
            const on = sh.onset;
            const fric = /^(s|z|sh|f|v|th|h|x|ch)/.test(on);
            const plos = /^[ptkbdgqc]/.test(on);
            const nasal = /^[mnlrwyj]/.test(on);
            let vStart = t;
            if (fric) {
              // A soft fricative before the vowel, kept low and below the harsh band.
              const band = on.startsWith('s') || on.startsWith('z') ? 4200 : on.startsWith('sh') || on.startsWith('ch') ? 2600 : 1600;
              const [fg, fe] = v.env(v.out, t, 0.02, on.startsWith('h') ? 0.04 : 0.07, 0.05);
              v.noise(t, fe, v.filter('bandpass', band, 1.2, fg));
              vStart = t + 0.05;
            } else if (plos) {
              const band = /^[pb]/.test(on) ? 900 : /^[td]/.test(on) ? 3000 : 1700;
              const [pg, pe] = v.env(v.out, t, 0.001, 0.12, 0.012);
              v.noise(t, pe, v.filter('bandpass', band, 1.5, pg));
              vStart = t + 0.02;
            }
            const vEnd = t + len;
            // Pitch: glide into the syllable's note (speech never jumps exactly).
            buzz.frequency.setTargetAtTime(f0, vStart - 0.01, 0.025);
            vibAmt.gain.setValueAtTime(f0 * 0.006, vStart);
            // Formants: a nasal/liquid onset starts from a murmur and opens into the vowel.
            if (nasal) {
              fmt.forEach((f, kk) => f.frequency.setValueAtTime([260, 1200, 2400][kk] * tu.formantScale, vStart));
              setFormants(sh.vowel, vStart, vStart + 0.05);
            } else setFormants(sh.vowel, vStart);
            if (sh.glide) {
              fmt.forEach((f, kk) => f.frequency.setValueAtTime(FORMANTS[sh.vowel][kk] * tu.formantScale, vEnd - len * 0.45));
              setFormants(sh.glide, vStart, vEnd);
            }
            // Loudness envelope for the voiced part (click-free ramps).
            vca.gain.setValueAtTime(0, vStart);
            vca.gain.linearRampToValueAtTime(peak * (nasal ? 0.5 : 1), vStart + 0.025);
            if (nasal) vca.gain.linearRampToValueAtTime(peak, vStart + 0.06);
            vca.gain.setValueAtTime(peak, Math.max(vStart + 0.06, vEnd - 0.07));
            vca.gain.linearRampToValueAtTime(0, vEnd);
            // A coda fricative ("-s") trails off as breath.
            if (/[szfh]$/.test(sh.coda)) {
              const [cg, ce] = v.env(v.out, vEnd - 0.03, 0.02, 0.05, 0.06);
              v.noise(vEnd - 0.03, ce, v.filter('bandpass', sh.coda.endsWith('s') ? 4000 : 1600, 1.2, cg));
            }
            t = vEnd + gap;
          });

          const ms = (end - ctx.currentTime) * 1000;
          const timer = setTimeout(() => {
            if (speech && speech.out === out) speech = null;
            resolve();
          }, ms);
          speech = {out, resolve, timer};
        } catch {
          resolve();
        }
      });
    },
  };
  return sound;
}

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createSound, decipherStep, languageTuning, midiToHz, parseSyllable, pitchContour, SCALES, scaleStep} from '../src/audio/sound';

// ---------------------------------------------------------------------------------------------
// A minimal fake AudioContext: records nodes, connections, parameter automation and source starts.

type Event = {type: string; value?: number; time: number};

class FakeParam {
  value: number;
  events: Event[] = [];
  constructor(v: number) {
    this.value = v;
  }
  setValueAtTime(value: number, time: number) {
    this.events.push({type: 'set', value, time});
    return this;
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.events.push({type: 'linear', value, time});
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    if (value <= 0) throw new RangeError('exponential ramp to non-positive value');
    this.events.push({type: 'exp', value, time});
    return this;
  }
  setTargetAtTime(value: number, time: number) {
    this.events.push({type: 'target', value, time});
    return this;
  }
  cancelScheduledValues(time: number) {
    this.events.push({type: 'cancel', time});
    return this;
  }
}

class FakeNode {
  kind: string;
  outputs: unknown[] = [];
  constructor(
    public ctx: FakeContext,
    kind: string,
  ) {
    this.kind = kind;
    ctx.nodes.push(this);
  }
  connect(dest: unknown) {
    this.outputs.push(dest);
    return dest;
  }
  disconnect() {
    this.outputs = [];
  }
}

class FakeSource extends FakeNode {
  started: number | null = null;
  stopped: number | null = null;
  onended: (() => void) | null = null;
  frequency = new FakeParam(440);
  type = 'sine';
  buffer: unknown = null;
  loop = false;
  start(t = 0) {
    this.started = t;
  }
  stop(t = 0) {
    this.stopped = t;
  }
  setPeriodicWave() {}
}

class FakeContext {
  nodes: FakeNode[] = [];
  currentTime = 10;
  sampleRate = 8000; // small buffers keep tests fast
  state: 'suspended' | 'running' = 'suspended';
  destination = {kind: 'destination'};
  resumes = 0;
  async resume() {
    this.resumes++;
    this.state = 'running';
  }
  createGain() {
    return Object.assign(new FakeNode(this, 'gain'), {gain: new FakeParam(1)});
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(this, 'filter'), {type: 'lowpass', frequency: new FakeParam(350), Q: new FakeParam(1)});
  }
  createDynamicsCompressor() {
    const p = () => new FakeParam(0);
    return Object.assign(new FakeNode(this, 'compressor'), {threshold: p(), knee: p(), ratio: p(), attack: p(), release: p()});
  }
  createWaveShaper() {
    return Object.assign(new FakeNode(this, 'shaper'), {curve: null, oversample: 'none'});
  }
  createConvolver() {
    return Object.assign(new FakeNode(this, 'convolver'), {buffer: null});
  }
  createOscillator() {
    return new FakeSource(this, 'osc');
  }
  createBufferSource() {
    return new FakeSource(this, 'buffer');
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from({length: channels}, () => new Float32Array(length));
    return {duration: length / sampleRate, getChannelData: (c: number) => data[c]};
  }
  createPeriodicWave() {
    return {};
  }
  sources() {
    return this.nodes.filter((n): n is FakeSource => n instanceof FakeSource);
  }
  gains() {
    return this.nodes.filter((n) => n.kind === 'gain') as (FakeNode & {gain: FakeParam})[];
  }
}

const withFake = async () => {
  const ctx = new FakeContext();
  const sound = createSound({contextFactory: () => ctx as unknown as AudioContext});
  await sound.unlock();
  return {ctx, sound};
};

/** Runs fn and returns the sources it started. */
const startedBy = (ctx: FakeContext, fn: () => void) => {
  const before = new Set(ctx.sources());
  fn();
  return ctx.sources().filter((s) => !before.has(s) && s.started !== null);
};

const allSounds = (s: ReturnType<typeof createSound>) => [
  () => s.stroke(400),
  () => s.select(),
  () => s.place(),
  () => s.decipher(3),
  () => s.refuse(),
  () => s.hint(),
  () => s.solve(),
  () => void s.speak(['ka', 'ru']),
];

// ---------------------------------------------------------------------------------------------

describe('without WebAudio', () => {
  it('every method is a safe no-op when there is no AudioContext', async () => {
    const sound = createSound({contextFactory: () => null});
    await expect(sound.unlock()).resolves.toBeUndefined();
    for (const play of allSounds(sound)) expect(play).not.toThrow();
    sound.setLanguageKey(5);
    sound.setAmbience(true);
    sound.setEnabled(false);
    expect(sound.enabled).toBe(false);
    await expect(sound.speak(['a', 'b'])).resolves.toBeUndefined();
  });

  it('survives a context constructor that throws', async () => {
    const sound = createSound({
      contextFactory: () => {
        throw new Error('NotAllowedError');
      },
    });
    await expect(sound.unlock()).resolves.toBeUndefined();
    for (const play of allSounds(sound)) expect(play).not.toThrow();
  });

  it('the default factory degrades to no-ops in Node (no AudioContext global)', async () => {
    const sound = createSound();
    await sound.unlock();
    expect(() => sound.place()).not.toThrow();
    await expect(sound.speak(['vé'])).resolves.toBeUndefined();
  });
});

describe('lifecycle', () => {
  it('stays silent before unlock, then creates and resumes the context once', async () => {
    const ctx = new FakeContext();
    let made = 0;
    const sound = createSound({
      contextFactory: () => {
        made++;
        return ctx as unknown as AudioContext;
      },
    });
    sound.select();
    expect(made).toBe(0);
    await sound.unlock();
    await sound.unlock();
    expect(made).toBe(1);
    expect(ctx.resumes).toBe(1);
    expect(startedBy(ctx, () => sound.select()).length).toBeGreaterThan(0);
  });

  it('plays nothing while the context is not running', async () => {
    const {ctx, sound} = await withFake();
    ctx.state = 'suspended';
    expect(startedBy(ctx, () => sound.place())).toHaveLength(0);
  });

  it('mutes with a fade and plays nothing while disabled', async () => {
    const {ctx, sound} = await withFake();
    sound.setEnabled(false);
    expect(sound.enabled).toBe(false);
    const fades = ctx.gains().flatMap((g) => g.gain.events.filter((e) => e.type === 'target' && e.value === 0));
    expect(fades.length).toBeGreaterThan(0);
    for (const play of allSounds(sound)) expect(startedBy(ctx, play)).toHaveLength(0);
    sound.setEnabled(true);
    ctx.currentTime += 1;
    expect(startedBy(ctx, () => sound.place()).length).toBeGreaterThan(0);
  });
});

describe('every sound', () => {
  it('starts sources that all stop, and every envelope starts and ends at silence (no clicks)', async () => {
    const {ctx, sound} = await withFake();
    const gainsBefore = new Set(ctx.gains());
    for (const play of allSounds(sound)) {
      ctx.currentTime += 5;
      const started = startedBy(ctx, play);
      expect(started.length).toBeGreaterThan(0);
      for (const s of started) {
        expect(s.stopped).not.toBeNull();
        expect(s.stopped!).toBeGreaterThan(s.started!);
      }
    }
    // Any per-sound gain that is automated must begin its automation from 0.
    const automated = ctx.gains().filter((g) => !gainsBefore.has(g) && g.gain.events.some((e) => e.type === 'linear' || e.type === 'exp'));
    expect(automated.length).toBeGreaterThan(10);
    for (const g of automated) {
      const first = g.gain.events[0];
      expect(first.type === 'set' && first.value === 0).toBe(true);
    }
  });

  it('tears itself down when its last source ends', async () => {
    const {ctx, sound} = await withFake();
    const started = startedBy(ctx, () => sound.place());
    const last = started.reduce((a, b) => (b.stopped! >= a.stopped! ? b : a));
    expect(last.onended).toBeTypeOf('function');
    const withOutputsBefore = ctx.gains().filter((g) => g.outputs.length > 0).length;
    last.onended!();
    expect(ctx.gains().filter((g) => g.outputs.length > 0).length).toBe(withOutputsBefore - 1);
  });

  it('a pen stroke lasts as long as the glyph draws', async () => {
    const {ctx, sound} = await withFake();
    const started = startedBy(ctx, () => sound.stroke(800));
    const end = Math.max(...started.map((s) => s.stopped!));
    expect(end - ctx.currentTime).toBeGreaterThan(0.8);
    expect(end - ctx.currentTime).toBeLessThan(1.0);
  });
});

describe('budget and variation', () => {
  it('rapid taps never stack: 50 selects at the same instant play once', async () => {
    const {ctx, sound} = await withFake();
    const started = startedBy(ctx, () => {
      for (let i = 0; i < 50; i++) sound.select();
    });
    const once = startedBy(ctx, () => {
      ctx.currentTime += 1;
      sound.select();
    });
    expect(started.length).toBe(once.length);
  });

  it('the voice budget caps concurrent events even when calls are spaced out', async () => {
    const {ctx, sound} = await withFake();
    let events = 0;
    for (let i = 0; i < 20; i++) {
      ctx.currentTime += 0.1; // each chime rings for ~2.5 s, so all 20 would overlap
      if (startedBy(ctx, () => sound.decipher(i + 1)).length > 0) events++;
    }
    expect(events).toBe(14);
    // Once they have rung out, sounds play again.
    ctx.currentTime += 5;
    expect(startedBy(ctx, () => sound.place()).length).toBeGreaterThan(0);
  });

  it('a burst of deciphers becomes an arpeggio, not a cluster', async () => {
    const {ctx, sound} = await withFake();
    const starts = [1, 2, 3].map((n) => {
      const s = startedBy(ctx, () => sound.decipher(n));
      return Math.min(...s.map((x) => x.started!));
    });
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(0.09 - 1e-9);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(0.09 - 1e-9);
  });

  it('places vary: consecutive tocks never use the same tile', async () => {
    const {ctx, sound} = await withFake();
    const pitches: number[] = [];
    for (let i = 0; i < 20; i++) {
      ctx.currentTime += 1;
      const s = startedBy(ctx, () => sound.place()).filter((x) => x.kind === 'osc');
      pitches.push(Math.min(...s.map((x) => x.frequency.value).filter((f) => f > 300)));
    }
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]).not.toBe(pitches[i - 1]);
  });
});

describe('tuning', () => {
  it('is deterministic per language and differs between languages', () => {
    expect(languageTuning(42)).toEqual(languageTuning(42));
    const keys = new Set(Array.from({length: 30}, (_, i) => JSON.stringify(languageTuning(i))));
    expect(keys.size).toBe(30);
    for (let i = 0; i < 200; i++) {
      const t = languageTuning(i * 7919);
      expect(t.rootMidi).toBeGreaterThanOrEqual(64);
      expect(t.rootMidi).toBeLessThanOrEqual(71);
      expect(SCALES).toContain(t.scale);
      expect(t.voiceMidi).toBeGreaterThanOrEqual(43);
      expect(t.voiceMidi).toBeLessThanOrEqual(57);
    }
  });

  it('every scale holds the fifth at index 3, which the cadence relies on', () => {
    for (const s of SCALES) expect(s[3]).toBe(7);
  });

  it('scale steps wrap into octaves, both ways', () => {
    const major = SCALES[0];
    expect([0, 1, 4, 5, 6, -1].map((k) => scaleStep(major, k))).toEqual([0, 2, 9, 12, 14, -3]);
  });

  it('deciphers climb two octaves, then stay within the top octave', () => {
    const steps = Array.from({length: 30}, (_, i) => decipherStep(i + 1));
    expect(steps.slice(0, 11)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(Math.max(...steps)).toBe(10);
    expect(Math.min(...steps.slice(11))).toBe(6);
  });

  it('the decipher chime rises in pitch with each glyph', async () => {
    const {ctx, sound} = await withFake();
    sound.setLanguageKey(99);
    const fundamentals = Array.from({length: 8}, (_, i) => {
      ctx.currentTime += 3;
      const s = startedBy(ctx, () => sound.decipher(i + 1)).filter((x) => x.kind === 'osc');
      // The chime's fundamental is the second-lowest sine (the lowest is the octave-below warmth).
      return s.map((x) => x.frequency.value).sort((a, b) => a - b)[1];
    });
    for (let i = 1; i < fundamentals.length; i++) expect(fundamentals[i]).toBeGreaterThan(fundamentals[i - 1]);
    const t = languageTuning(99);
    expect(fundamentals[0]).toBeCloseTo(midiToHz(t.rootMidi), 1);
  });
});

describe('voice', () => {
  it('parses romanised syllables into onset, vowel and stress', () => {
    expect(parseSyllable('ka')).toMatchObject({onset: 'k', vowel: 'a', glide: null, coda: '', stressed: false});
    expect(parseSyllable('vé')).toMatchObject({onset: 'v', vowel: 'e', stressed: true});
    expect(parseSyllable('thi')).toMatchObject({onset: 'th', vowel: 'i'});
    expect(parseSyllable('mai')).toMatchObject({onset: 'm', vowel: 'a', glide: 'i'});
    expect(parseSyllable('-n')).toMatchObject({vowel: 'ə', coda: 'n'});
    expect(parseSyllable('Ros')).toMatchObject({onset: 'r', vowel: 'o', coda: 's'});
    expect(parseSyllable('kuu')).toMatchObject({vowel: 'u', glide: null, stressed: true});
  });

  it('the contour drifts down and lifts stressed syllables', () => {
    const tu = {...languageTuning(1), contour: 'fall' as const};
    const words = ['ka', 'ru', 'to', 'mi'];
    const flat = pitchContour(tu, words.map(parseSyllable), words);
    expect(flat[flat.length - 1]).toBeLessThan(flat[0]);
    const stressed = ['ka', 'rú', 'to', 'mi'];
    const c = pitchContour(tu, stressed.map(parseSyllable), stressed);
    expect(c[1] - flat[1]).toBeCloseTo(2);
  });

  it('a tonal language gives the same syllable the same tone', () => {
    const tu = {...languageTuning(3), contour: 'tonal' as const};
    const w = ['ka', 'ka'];
    const c = pitchContour(tu, w.map(parseSyllable), w);
    // Same tone; only the declination and final lowering differ.
    expect(c[0] - c[1]).toBeCloseTo(3 + 1.5);
  });

  describe('timing', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('speak resolves after the utterance, and a new utterance cuts off the old one', async () => {
      const ctx = new FakeContext();
      ctx.state = 'running';
      const sound = createSound({contextFactory: () => ctx as unknown as AudioContext});
      await sound.unlock();
      let first = false;
      let second = false;
      void sound.speak(['ka', 'ru', 'to']).then(() => (first = true));
      await vi.advanceTimersByTimeAsync(50);
      expect(first).toBe(false);
      void sound.speak(['mi', 'lo'], 100).then(() => (second = true));
      await vi.advanceTimersByTimeAsync(0);
      expect(first).toBe(true); // interrupted
      expect(second).toBe(false);
      await vi.advanceTimersByTimeAsync(2000);
      expect(second).toBe(true);
    });

    it('speaking nothing, or while muted, resolves at once', async () => {
      const ctx = new FakeContext();
      ctx.state = 'running';
      const sound = createSound({contextFactory: () => ctx as unknown as AudioContext});
      await sound.unlock();
      await expect(sound.speak([])).resolves.toBeUndefined();
      sound.setEnabled(false);
      await expect(sound.speak(['ka'])).resolves.toBeUndefined();
    });
  });
});

describe('ambience', () => {
  it('is off by default, fades in when asked, and fades out with its sources stopped', async () => {
    const {ctx, sound} = await withFake();
    const unstopped = () => ctx.sources().filter((s) => s.started !== null && s.stopped === null);
    expect(unstopped()).toHaveLength(0);
    sound.setAmbience(true);
    expect(unstopped().length).toBeGreaterThan(0);
    sound.setLanguageKey(1234); // retunes without throwing
    sound.setAmbience(false);
    expect(unstopped()).toHaveLength(0);
  });
});

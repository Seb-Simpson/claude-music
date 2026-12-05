import * as ToneMidi from '@tonejs/midi';
import type {Hand, Note, ParsedMidi, PedalEvent} from './types';

// @tonejs/midi is CommonJS: resolve the class under both ESM and bundler interop.
const Midi: typeof ToneMidi.Midi = ToneMidi.Midi ?? (ToneMidi as unknown as {default: typeof ToneMidi}).default.Midi;

const MIDDLE_C = 60;
const DRUM_CHANNEL = 9;

const nameHand = (name: string): Hand | null => {
  const s = name.toLowerCase();
  if (/\b(left|lh|l\.?h\.?|bass)\b/.test(s)) return 'L';
  if (/\b(right|rh|r\.?h\.?|melody)\b/.test(s)) return 'R';
  return null;
};

/**
 * Parse a MIDI file into notes with hand assignment, sustain-pedal events and
 * total duration. Time is shifted so the first note starts at 0.
 *
 * Hands: two note tracks → named Left/Right if so, else the higher-pitched
 * track is the right hand. Any other layout → split at middle C.
 */
export const parseMidi = (data: Uint8Array): ParsedMidi => {
  const midi = new Midi(data);
  const tracks = midi.tracks.filter((t) => t.notes.length > 0 && t.channel !== DRUM_CHANNEL);

  let handOf: (trackIndex: number, pitch: number) => Hand = (_, pitch) => (pitch < MIDDLE_C ? 'L' : 'R');
  if (tracks.length === 2) {
    const named = tracks.map((t) => nameHand(t.name));
    let right: number;
    if (named[0] && named[1] && named[0] !== named[1]) {
      right = named[0] === 'R' ? 0 : 1;
    } else {
      const avg = tracks.map((t) => t.notes.reduce((s, n) => s + n.midi, 0) / t.notes.length);
      right = avg[0] >= avg[1] ? 0 : 1;
    }
    handOf = (i) => (i === right ? 'R' : 'L');
  }

  const raw: Note[] = tracks.flatMap((t, i) =>
    t.notes.map((n) => ({
      midi: n.midi,
      start: n.time,
      duration: n.duration,
      velocity: n.velocity,
      hand: handOf(i, n.midi),
    })),
  );
  if (raw.length === 0) return {notes: [], pedal: [], duration: 0};

  const offset = Math.min(...raw.map((n) => n.start));
  const notes = raw
    .map((n) => ({...n, start: round(n.start - offset)}))
    .sort((a, b) => a.start - b.start || a.midi - b.midi);

  const pedalRaw = midi.tracks
    .flatMap((t) => t.controlChanges[64] ?? [])
    .map((cc) => ({time: Math.max(0, round(cc.time - offset)), down: cc.value >= 0.5}))
    .sort((a, b) => a.time - b.time);
  // Collapse repeated states so consumers only see real changes.
  const pedal: PedalEvent[] = [];
  for (const e of pedalRaw) {
    const prev = pedal.at(-1);
    if (prev && prev.time === e.time) pedal.pop();
    if ((pedal.at(-1)?.down ?? false) !== e.down) pedal.push(e);
  }

  const duration = Math.max(...notes.map((n) => n.start + n.duration));
  return {notes, pedal, duration};
};

const round = (x: number) => Math.round(x * 1e6) / 1e6;

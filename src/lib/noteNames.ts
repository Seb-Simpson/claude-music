import type {Note} from './types';

const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const C_MAJOR = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
/** Major-key tonics (pitch class) written with flats: F, B♭, E♭, A♭, D♭, G♭. */
const FLAT_KEYS = new Set([5, 10, 3, 8, 1, 6]);
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** Name of a pitch, spelled for the given major key (tonic pitch class). */
export const noteName = (midi: number, key: number) => {
  const pc = ((midi % 12) + 12) % 12;
  if (key === 0) return C_MAJOR[pc];
  return (FLAT_KEYS.has(key) ? FLATS : SHARPS)[pc];
};

/**
 * Best-fitting major key (tonic pitch class): the scale that covers the most
 * note-time, tie-broken toward the key whose tonic and dominant are used most.
 * Relative minors share the major key's spelling, so this is enough for names.
 */
export const detectKey = (notes: Note[]): number => {
  if (notes.length === 0) return 0;
  const weight = new Array(12).fill(0);
  for (const n of notes) weight[n.midi % 12] += Math.max(n.duration, 0.1);
  let best = 0;
  let bestScore = -Infinity;
  for (let k = 0; k < 12; k++) {
    const inScale = MAJOR.reduce((s, d) => s + weight[(k + d) % 12], 0);
    const score = inScale * 10 + weight[k] + weight[(k + 7) % 12] * 0.5;
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = k;
    }
  }
  return best;
};

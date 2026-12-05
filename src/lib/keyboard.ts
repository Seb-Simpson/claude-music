import type {Note} from './types';

export type KeyLayout = {midi: number; x: number; width: number; black: boolean};

export const LOWEST = 21; // A0
export const HIGHEST = 108; // C8
const MIN_SPAN = 36; // three octaves
const MAX_SPAN = 60; // five octaves (61 keys)

const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlack = (midi: number) => BLACK.has(((midi % 12) + 12) % 12);

/** Visible key range: whole octaves C..C around the music, ≥3 octaves, else full 88 keys. */
export const keyRange = (notes: Note[]): {low: number; high: number} => {
  if (notes.length === 0) return {low: 48, high: 84};
  const min = Math.min(...notes.map((n) => n.midi));
  const max = Math.max(...notes.map((n) => n.midi));
  let low = Math.floor(min / 12) * 12;
  let high = Math.ceil(max / 12) * 12;
  while (high - low < MIN_SPAN) {
    // Grow toward the side with more room around the music.
    if (min - low <= high - max) low -= 12;
    else high += 12;
  }
  if (high - low > MAX_SPAN || low < LOWEST || high > HIGHEST) {
    if (high - low > MAX_SPAN) return {low: LOWEST, high: HIGHEST};
    low = Math.max(low, LOWEST);
    high = Math.min(high, HIGHEST);
  }
  return {low, high};
};

// Black key centre offset from the white-key boundary, as a fraction of a white key.
const BLACK_OFFSET: Record<number, number> = {1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12};
export const BLACK_WIDTH = 0.6;

/** Positions of every key from low..high (inclusive, both white) across `width` px. */
export const layoutKeys = (low: number, high: number, width: number): KeyLayout[] => {
  let whites = 0;
  for (let m = low; m <= high; m++) if (!isBlack(m)) whites++;
  const w = width / whites;
  const keys: KeyLayout[] = [];
  let wi = 0;
  for (let m = low; m <= high; m++) {
    if (isBlack(m)) {
      const center = wi * w + BLACK_OFFSET[m % 12] * w;
      keys.push({midi: m, x: center - (BLACK_WIDTH * w) / 2, width: BLACK_WIDTH * w, black: true});
    } else {
      keys.push({midi: m, x: wi * w, width: w, black: false});
      wi++;
    }
  }
  return keys;
};

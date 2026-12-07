/** Small shared helpers for the language generator: morpheme key lists and seeded streams. */
import {Rng} from '../core/rng';
import {ADJECTIVES, type Affix, type MorphemeKey, NOUNS, VERBS} from '../core/types';

export type RootKey = Exclude<MorphemeKey, Affix>;

export const ROOT_KEYS: readonly RootKey[] = [
  ...NOUNS.map((n) => `n:${n}` as const),
  ...VERBS.map((v) => `v:${v}` as const),
  ...ADJECTIVES.map((a) => `a:${a}` as const),
];
export const AFFIX_KEYS: readonly Affix[] = ['plural', 'past', 'obj'];
export const ALL_KEYS: readonly MorphemeKey[] = [...ROOT_KEYS, ...AFFIX_KEYS];

/**
 * Each generation stage draws from its own stream derived from the seed, so stages never disturb
 * each other: forcing a word order (a tier constraint) leaves a language's sounds and roots alone.
 */
export const STAGE = {grammar: 1, phonology: 2, roots: 3, affixes: 4, names: 5, glyphIds: 6, hue: 7, glyphShapes: 8} as const;

export const streamFor = (seed: number, stage: number): Rng => {
  let h = (seed ^ Math.imul(stage, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return new Rng((h ^ (h >>> 16)) >>> 0);
};

/** Pick from [value, weight] pairs. */
export const weighted = <T>(rng: Rng, entries: readonly (readonly [T, number])[]): T => {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng.next() * total;
  for (const [v, w] of entries) if ((r -= w) < 0) return v;
  return entries[entries.length - 1][0];
};

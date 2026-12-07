/**
 * The lexicon: a romanised sound for every morpheme.
 *
 * Roots are 1-3 syllables, all distinct and at least two sound-changes apart (ignoring tone and
 * length marks, which a player barely sees), never English words, never offensive. Adjectives use
 * the world's most widespread sound symbolism: "small" takes front/high vowels (i, e: teeny,
 * petit, chiisai), "big" takes open/back vowels (a, o, u).
 *
 * Affixes are short (one syllable, a lone vowel, or a single consonant), written with a hyphen on
 * the side where they attach: "-ka" (suffix) or "ni-" (prefix). Every root+affix combination the
 * grammar can produce is checked for offensive readings.
 */
import type {Rng} from '../core/rng';
import type {Affix, Grammar} from '../core/types';
import {distance, hyphenate, isEnglish, isOffensive, makeAffixBody, makeWord, type Phonology, skeleton} from './phonology';
import {AFFIX_KEYS, ROOT_KEYS, type RootKey, weighted} from './util';

const SMALL_VOWELS = ['i', 'e', 'ü'];
const BIG_VOWELS = ['a', 'o', 'u'];

/** Generation is bounded: these are attempt budgets, far above what any seed needs (see tests). */
const ROOT_ATTEMPTS = 600;
const AFFIX_ATTEMPTS = 300;

export function makeRoots(rng: Rng, ph: Phonology): Record<RootKey, string> {
  const out = {} as Record<RootKey, string>;
  const taken: string[][] = [];
  // Shuffled so no meaning systematically gets the leftovers of a crowded sound space.
  for (const key of rng.shuffle([...ROOT_KEYS])) {
    let found: string | null = null;
    for (let attempt = 0; attempt < ROOT_ATTEMPTS && !found; attempt++) {
      const symbolic = attempt < 300 ? (key === 'a:small' ? SMALL_VOWELS : key === 'a:big' ? BIG_VOWELS : undefined) : undefined;
      // After many misses (a small inventory), allow one syllable longer and closer neighbours.
      const n = weighted(rng, ph.lengths) + (attempt >= 400 ? 1 : 0);
      const w = makeWord(rng, ph, n, {vowels: symbolic});
      if (!w || isEnglish(w) || isOffensive(w)) continue;
      const sk = skeleton(w);
      if (sk.length < 2) continue; // a lone vowel is too slight for a root
      const minD = attempt < 400 ? 2 : 1;
      if (taken.some((t) => distance(t, sk) < minD)) continue;
      found = w;
    }
    if (!found) throw new Error(`lang: could not find a root for ${key} (profile ${ph.profile})`);
    out[key] = found;
    taken.push(skeleton(found));
  }
  return out;
}

/** English inflections we refuse, so the language never reads as English in disguise. */
const ENGLISH_AFFIX: Partial<Record<Affix, string[]>> = {plural: ['s', 'es'], past: ['d', 'ed']};

/** Positions used for each affix; an unmarked object still gets a (never used) suffix sound. */
export const affixPos = (g: Grammar, a: Affix) => (a === 'obj' ? (g.obj ?? 'suffix') : g[a]);

export function makeAffixes(rng: Rng, ph: Phonology, g: Grammar, roots: Record<RootKey, string>): Record<Affix, string> {
  for (let round = 0; round < 20; round++) {
    const set = affixSet(rng, ph, g, roots);
    if (set) return Object.fromEntries(AFFIX_KEYS.map((a) => [a, hyphenate(set[a], affixPos(g, a))])) as Record<Affix, string>;
  }
  throw new Error('lang: could not find a clean affix set');
}

/** One attempt at the three affix bodies; null if a plural+object noun form reads offensively. */
function affixSet(rng: Rng, ph: Phonology, g: Grammar, roots: Record<RootKey, string>): Record<Affix, string> | null {
  const out = {} as Record<Affix, string>;
  const rootSk = new Set(Object.values(roots).map((r) => skeleton(r).join('')));
  const used = new Set<string>();
  for (const a of AFFIX_KEYS) {
    const pos = affixPos(g, a);
    let found: string | null = null;
    for (let attempt = 0; attempt < AFFIX_ATTEMPTS && !found; attempt++) {
      const body = makeAffixBody(rng, ph, pos);
      const sk = skeleton(body).join('');
      if (used.has(sk) || rootSk.has(sk) || ENGLISH_AFFIX[a]?.includes(sk) || isOffensive(body)) continue;
      const attach = (r: string) => (pos === 'prefix' ? body + r : r + body);
      const hosts = Object.entries(roots).filter(([k]) => (a === 'past' ? k.startsWith('v:') : k.startsWith('n:')));
      if (hosts.some(([, r]) => isOffensive(attach(r)))) continue;
      found = body;
    }
    if (!found) throw new Error(`lang: could not find an affix for ${a}`);
    used.add(skeleton(found).join(''));
    out[a] = found;
  }
  // Nouns can carry plural and object marker together: check those combined forms as well.
  if (g.obj) {
    for (const [k, r] of Object.entries(roots)) {
      if (!k.startsWith('n:')) continue;
      const withPl = g.plural === 'prefix' ? out.plural + r : r + out.plural;
      const full = g.obj === 'prefix' ? out.obj + withPl : withPl + out.obj;
      if (isOffensive(full)) return null;
    }
  }
  return out;
}

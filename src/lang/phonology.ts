/**
 * Phonology: each language gets its own sound.
 *
 * A language starts from one of six SOUND PROFILES (loosely modelled on real areal types, never
 * copying one language), then draws its own sub-inventory and its own favourite sounds:
 *
 *  - isle    open syllables only, few consonants, long vowels (Polynesian / Japanese-like): "tamaki"
 *  - harmony front/back vowel harmony with ä ö ü, closed syllables, long vowels doubled: "kälvö"
 *  - vale    liquids and onset clusters (tr, pr, kl), codas l r n s: "velorin"
 *  - ridge   uvular q, affricates ts ch, velar fricative kh, many closed syllables: "khatsaq"
 *  - delta   lexical tone marked with accents (á high, à low), nasal codas, short roots: "tàngó"
 *  - reed    no fricatives, three vowels, ng ny rr, codas n l rr ng (Australian-like): "ngarrinyu"
 *
 * Romanisation is designed to be unambiguous: consonant digraphs are ch kh ng ny rr sh th ts; a
 * doubled vowel is one long vowel. Every generated word must round-trip through `syllabify`, which
 * rules out ambiguous junctions such as coda n + onset g ("ng") by construction.
 */
import type {Rng} from '../core/rng';
import {ENGLISH, OFFENSIVE, OFFENSIVE_WORDS} from './blocklist';
import {weighted} from './util';

export type ProfileId = 'isle' | 'harmony' | 'vale' | 'ridge' | 'delta' | 'reed';
type Shape = 'V' | 'CV' | 'CVC' | 'CVN' | 'CCV';

type Profile = {
  core: string[];
  optional: string[];
  /** Chance of keeping each optional consonant. */
  keep: number;
  /** Groups from which at least one member is always kept (e.g. Polynesian l-or-r). */
  oneOf?: string[][];
  vowels: string[];
  /** Vowel harmony classes; vowels in neither class are neutral. */
  harmony?: {back: string[]; front: string[]};
  codas: string[];
  clusters: [string, string][];
  shapes: [Shape, number][];
  /** Root length in syllables: [count, weight]. */
  lengths: [number, number][];
  long?: {mark: 'macron' | 'double'; p: number};
  tone?: boolean;
};

const PROFILES: Record<ProfileId, Profile> = {
  isle: {
    core: ['t', 'k', 'm', 'n'],
    optional: ['p', 'h', 'w', 'f', 's', 'ng', 'v'],
    keep: 0.6,
    oneOf: [['l', 'r']],
    vowels: ['a', 'e', 'i', 'o', 'u'],
    codas: [],
    clusters: [],
    shapes: [['CV', 85], ['V', 15]],
    lengths: [[1, 8], [2, 55], [3, 37]],
    long: {mark: 'macron', p: 0.12},
  },
  harmony: {
    core: ['t', 'k', 'm', 'n', 's', 'l', 'r'],
    optional: ['p', 'v', 'h', 'y', 'd', 'g', 'b', 'sh', 'ch'],
    keep: 0.5,
    vowels: ['a', 'e', 'i', 'o', 'u', 'ä', 'ö', 'ü'],
    harmony: {back: ['a', 'o', 'u'], front: ['ä', 'ö', 'ü']},
    codas: ['n', 'l', 'r', 's', 't', 'k'],
    clusters: [],
    shapes: [['CV', 55], ['CVC', 35], ['V', 10]],
    lengths: [[1, 10], [2, 60], [3, 30]],
    long: {mark: 'double', p: 0.14},
  },
  vale: {
    core: ['t', 'n', 'l', 'r', 's', 'm'],
    optional: ['p', 'k', 'b', 'd', 'g', 'f', 'v', 'th', 'y', 'w'],
    keep: 0.55,
    vowels: ['a', 'e', 'i', 'o', 'u'],
    codas: ['l', 'r', 'n', 's'],
    clusters: [['t', 'r'], ['p', 'r'], ['b', 'r'], ['d', 'r'], ['k', 'r'], ['g', 'r'], ['f', 'l'], ['k', 'l'], ['p', 'l'], ['th', 'r']],
    shapes: [['CV', 55], ['CVC', 25], ['CCV', 12], ['V', 8]],
    lengths: [[1, 10], [2, 50], [3, 40]],
  },
  ridge: {
    core: ['k', 't', 'n', 'm', 's', 'r'],
    optional: ['p', 'b', 'd', 'g', 'q', 'ts', 'ch', 'kh', 'sh', 'z', 'h', 'w', 'y', 'l'],
    keep: 0.5,
    oneOf: [['q', 'kh', 'ts']],
    vowels: ['a', 'e', 'i', 'o', 'u'],
    codas: ['k', 't', 'q', 's', 'sh', 'n', 'r', 'l', 'kh', 'ts', 'm'],
    clusters: [],
    shapes: [['CVC', 50], ['CV', 45], ['V', 5]],
    lengths: [[1, 35], [2, 55], [3, 10]],
  },
  delta: {
    core: ['t', 'k', 'n', 'm', 'l'],
    optional: ['p', 'b', 'd', 'g', 'f', 's', 'h', 'w', 'y', 'ny'],
    keep: 0.6,
    vowels: ['a', 'e', 'i', 'o', 'u'],
    codas: ['n', 'ng', 'm'],
    clusters: [],
    shapes: [['CV', 70], ['CVN', 30]],
    lengths: [[1, 35], [2, 60], [3, 5]],
    tone: true,
  },
  reed: {
    core: ['k', 'p', 't', 'm', 'n', 'ng', 'l', 'r', 'w', 'y'],
    optional: ['rr', 'ny', 'j', 'd'],
    keep: 0.6,
    vowels: ['a', 'i', 'u'],
    codas: ['n', 'l', 'rr', 'ng', 'm'],
    clusters: [],
    shapes: [['CV', 65], ['CVC', 35]],
    lengths: [[1, 5], [2, 55], [3, 40]],
    long: {mark: 'double', p: 0.08},
  },
};
export const PROFILE_IDS = Object.keys(PROFILES) as ProfileId[];

/** How common each sound is across languages; each language then perturbs these. */
const BASE_FREQ: Record<string, number> = {
  t: 10, k: 9, n: 10, m: 9, s: 8, l: 7, r: 7, p: 6, h: 5, d: 5, b: 4, g: 4, y: 4, w: 4, f: 3, v: 3,
  z: 2, sh: 3, ch: 2, j: 2, th: 2, kh: 3, ts: 3, q: 3, ng: 3, ny: 2, rr: 3,
  a: 10, i: 8, u: 7, e: 6, o: 6, 'ä': 4, 'ö': 3, 'ü': 3,
};

export type Phonology = {
  profile: ProfileId;
  consonants: string[];
  vowels: string[];
  harmony?: {back: string[]; front: string[]};
  codas: string[];
  clusters: [string, string][];
  shapes: [Shape, number][];
  lengths: [number, number][];
  long?: {mark: 'macron' | 'double'; p: number};
  tone: boolean;
  /** This language's own frequency for each sound. */
  freq: Record<string, number>;
};

export function generatePhonology(rng: Rng): Phonology {
  const profile = rng.pick(PROFILE_IDS);
  const P = PROFILES[profile];
  const consonants = [...P.core];
  for (const c of P.optional) if (rng.chance(P.keep)) consonants.push(c);
  for (const group of P.oneOf ?? []) if (!group.some((c) => consonants.includes(c))) consonants.push(rng.pick(group));
  // Enough consonants for 26 well-separated roots.
  for (const c of P.optional) if (consonants.length < 8 && !consonants.includes(c)) consonants.push(c);
  const codas = P.codas.filter((c) => consonants.includes(c) && rng.chance(0.8));
  const shapes = P.shapes.filter(([s]) => (s !== 'CVC' && s !== 'CVN') || codas.length > 0);
  const clusters = P.clusters.filter(([a, b]) => consonants.includes(a) && consonants.includes(b));
  const freq: Record<string, number> = {};
  for (const x of [...consonants, ...P.vowels]) freq[x] = BASE_FREQ[x] * rng.range(0.5, 1.8);
  return {
    profile,
    consonants,
    vowels: P.vowels,
    harmony: P.harmony,
    codas,
    clusters: clusters.length ? clusters : [],
    shapes: clusters.length ? shapes : shapes.filter(([s]) => s !== 'CCV'),
    lengths: P.lengths,
    long: P.long,
    tone: !!P.tone,
    freq,
  };
}

// ---------------------------------------------------------------------------------------------
// Romanised text: graphemes, syllables, plain forms.

const DIGRAPHS = new Set(['ch', 'kh', 'ng', 'ny', 'rr', 'sh', 'th', 'ts']);
const baseOf = (ch: string) => ch.normalize('NFD')[0];
const isVowelChar = (ch: string) => ch !== undefined && 'aeiou'.includes(baseOf(ch));
export const isVowel = (g: string) => isVowelChar([...g][0]);

/** Split romanised text into graphemes: digraph consonants, single letters, and long vowels ("aa"). */
export function graphemes(word: string): string[] {
  const chars = [...word.normalize('NFC')];
  const out: string[] = [];
  for (let i = 0; i < chars.length; ) {
    const two = chars[i] + (chars[i + 1] ?? '');
    if (DIGRAPHS.has(two) || (isVowelChar(chars[i]) && chars[i + 1] === chars[i])) {
      out.push(two);
      i += 2;
    } else out.push(chars[i++]);
  }
  return out;
}

const CLUSTER_FIRST = new Set(['p', 't', 'k', 'b', 'd', 'g', 'f', 'th']);
const isOnsetCluster = (a: string, b: string) => CLUSTER_FIRST.has(a) && (b === 'r' || b === 'l');

/**
 * Split a romanised form into syllables, e.g. "vethi-ka" -> ["ve", "thi", "ka"]. Hyphens are hard
 * boundaries. Between two vowels one consonant starts the next syllable; of two, the first closes
 * the syllable unless they form an onset cluster (tr, kl, ...). For the language's voice on solve.
 */
export function syllabify(word: string): string[] {
  return word.split('-').filter(Boolean).flatMap(syllabifyPart);
}

function syllabifyPart(w: string): string[] {
  const g = graphemes(w);
  const nuclei = g.flatMap((x, i) => (isVowel(x) ? [i] : []));
  if (nuclei.length === 0) return [w];
  const out: string[] = [];
  let start = 0;
  for (let k = 0; k < nuclei.length - 1; k++) {
    const next = nuclei[k + 1];
    const between = next - nuclei[k] - 1;
    const split = between === 0 ? next : between >= 2 && isOnsetCluster(g[next - 2], g[next - 1]) ? next - 2 : next - 1;
    out.push(g.slice(start, split).join(''));
    start = split;
  }
  out.push(g.slice(start).join(''));
  return out;
}

/** Lowercase ASCII-ish form: no hyphens, no tone, length or umlaut marks. */
export const plain = (w: string) => w.normalize('NFD').replace(/\p{M}/gu, '').replace(/-/g, '').toLowerCase();

/** What a reader perceives: graphemes of the plain form, long vowels shortened. Used for similarity. */
export const skeleton = (w: string) => graphemes(plain(w)).map((g) => (isVowel(g) ? g[0] : g));

/** Levenshtein distance between two grapheme sequences. */
export function distance(a: string[], b: string[]): number {
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Contains an offensive fragment, or is a blocked whole word. */
export const isOffensive = (w: string) => {
  const p = plain(w);
  return OFFENSIVE_WORDS.has(p) || OFFENSIVE.some((f) => p.includes(f));
};

/** Reads as an English word (also checked with long vowels shortened: "tuuna" reads as "tuna"). */
export const isEnglish = (w: string) => ENGLISH.has(plain(w)) || ENGLISH.has(skeleton(w).join(''));

// ---------------------------------------------------------------------------------------------
// Word building.

type Syl = {onset: string[]; v: string; coda?: string};

const SONORANT = new Set(['m', 'n', 'ng', 'ny', 'l', 'r', 'rr', 'y', 'w']);
const PLAIN_STOP = new Set(['p', 't', 'k']);

/** Is coda + following onset an easy junction? Keeps clusters pronounceable ("kat-na", not "kats-qot"). */
function junctionOk(coda: string, onset: string[]): boolean {
  if (onset.length === 2 && !['s', 'n', 'l', 'r'].includes(coda)) return false;
  const o = onset[0];
  if (SONORANT.has(coda) || coda === 's' || coda === 'sh') return true;
  if (SONORANT.has(o)) return true;
  return PLAIN_STOP.has(coda) && (PLAIN_STOP.has(o) || o === 's');
}

const MARK = {high: '́', low: '̀', macron: '̄'};

function nucleus(rng: Rng, ph: Phonology, pool: string[], allowLong: boolean): string {
  const v = weighted(rng, pool.map((x) => [x, ph.freq[x] ?? 1] as const));
  if (ph.tone) {
    const t = rng.next();
    return t < 0.35 ? (v + MARK.high).normalize('NFC') : t < 0.6 ? (v + MARK.low).normalize('NFC') : v;
  }
  if (allowLong && ph.long && rng.chance(ph.long.p)) return ph.long.mark === 'double' ? v + v : (v + MARK.macron).normalize('NFC');
  return v;
}

const pickC = (rng: Rng, ph: Phonology, from: string[]) => weighted(rng, from.map((c) => [c, ph.freq[c] ?? 1] as const));

function syllable(rng: Rng, ph: Phonology, shape: Shape, pool: string[], allowLong: boolean): Syl {
  const onset = shape === 'V' ? [] : shape === 'CCV' ? [...rng.pick(ph.clusters)] : [pickC(rng, ph, ph.consonants)];
  const v = nucleus(rng, ph, pool, allowLong && shape !== 'CVC' && shape !== 'CVN');
  const nasals = ph.codas.filter((c) => c === 'n' || c === 'm' || c === 'ng');
  const coda = shape === 'CVC' ? pickC(rng, ph, ph.codas) : shape === 'CVN' ? pickC(rng, ph, nasals.length ? nasals : ph.codas) : undefined;
  return {onset, v, coda};
}

const render = (s: Syl) => s.onset.join('') + s.v + (s.coda ?? '');

/** The vowels a word may use: optional restriction (sound symbolism), then one harmony class. */
function vowelPool(rng: Rng, ph: Phonology, only?: string[]): string[] {
  let pool = only ? ph.vowels.filter((v) => only.includes(v)) : ph.vowels;
  if (pool.length === 0) pool = ph.vowels;
  if (ph.harmony) {
    const cls = rng.chance(0.5) ? ph.harmony.back : ph.harmony.front;
    const other = cls === ph.harmony.back ? ph.harmony.front : ph.harmony.back;
    const harmonic = pool.filter((v) => !other.includes(v));
    if (harmonic.length) pool = harmonic;
  }
  return pool;
}

/**
 * One candidate word of `n` syllables, or null if it breaks the phonotactics (bad junction,
 * ambiguous romanisation). Vowel-initial syllables only start a word, so there is no hiatus.
 */
export function makeWord(rng: Rng, ph: Phonology, n: number, opts: {vowels?: string[]; shapes?: Shape[]} = {}): string | null {
  const pool = vowelPool(rng, ph, opts.vowels);
  const sylls: Syl[] = [];
  for (let i = 0; i < n; i++) {
    const shapes = ph.shapes.filter(([s]) => (i === 0 || s !== 'V') && (!opts.shapes || opts.shapes.includes(s)));
    if (!shapes.length) return null;
    const s = syllable(rng, ph, weighted(rng, shapes), pool, true);
    const prev = sylls[i - 1];
    if (prev?.coda && !junctionOk(prev.coda, s.onset)) return null;
    sylls.push(s);
  }
  const parts = sylls.map(render);
  const word = parts.join('');
  if (/(.)\1\1/u.test(word) || word.startsWith('rr')) return null; // "karrra", "kaaa"; trills never start words
  const back = syllabify(word);
  if (back.length !== parts.length || back.some((b, i) => b !== parts[i])) return null;
  return word;
}

/** Wrap a single-syllable affix body: "-ka" for suffixes, "ni-" for prefixes. */
export const hyphenate = (body: string, pos: 'prefix' | 'suffix') => (pos === 'prefix' ? `${body}-` : `-${body}`);

/**
 * A short affix body: one open syllable (most often), a lone vowel, or for suffixes a single
 * coda consonant or vowel+coda ("-n", "-ek"), only where the language allows closed syllables.
 */
export function makeAffixBody(rng: Rng, ph: Phonology, pos: 'prefix' | 'suffix'): string {
  const hasCoda = ph.codas.length > 0;
  const hasV = ph.shapes.some(([s]) => s === 'V');
  const kinds: ['CV' | 'V' | 'C' | 'VC', number][] = [['CV', 6], ['V', hasV ? 1.5 : 0.4], ['C', pos === 'suffix' && hasCoda ? 2 : 0], ['VC', hasCoda ? 1 : 0]];
  const pool = vowelPool(rng, ph);
  const v = () => weighted(rng, pool.map((x) => [x, ph.freq[x] ?? 1] as const));
  switch (weighted(rng, kinds)) {
    case 'CV':
      return pickC(rng, ph, ph.consonants) + v();
    case 'V':
      return v();
    case 'C':
      return pickC(rng, ph, ph.codas);
    case 'VC':
      return v() + pickC(rng, ph, ph.codas);
  }
}

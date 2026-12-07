/**
 * Glossa's shared contracts. Every module (language, puzzle, presentation) codes against these
 * types; change them only through the lead designer.
 *
 * Vocabulary:
 *  - A MEANING is what a sentence says (shown to the player as a pictogram scene).
 *  - A MORPHEME is one unit of meaning: a noun, verb or adjective root, or a grammatical affix.
 *  - Every morpheme of a language is written with exactly one GLYPH. Glyph ids are opaque to the
 *    player ("g3"); which morpheme a glyph writes is the secret the player deciphers.
 *  - A WORD is a run of glyphs; a sentence is a list of words.
 */

export const NOUNS = [
  // animate (can be subjects)
  'bird', 'fish', 'cat', 'dog', 'horse', 'snake', 'child', 'woman', 'frog', 'bear',
  // inanimate (objects only)
  'tree', 'flower', 'apple', 'egg', 'stone', 'boat', 'house', 'star',
] as const;
export type Noun = (typeof NOUNS)[number];
export const ANIMATE: readonly Noun[] = ['bird', 'fish', 'cat', 'dog', 'horse', 'snake', 'child', 'woman', 'frog', 'bear'];

export const VERBS = ['see', 'eat', 'chase', 'carry', 'sleep', 'sing'] as const;
export type Verb = (typeof VERBS)[number];
export const INTRANSITIVE: readonly Verb[] = ['sleep', 'sing'];

export const ADJECTIVES = ['big', 'small'] as const;
export type Adjective = (typeof ADJECTIVES)[number];

export type Affix = 'plural' | 'past' | 'obj';
/** String keys so morphemes work as map keys: 'n:bird', 'v:see', 'a:big', 'plural', 'past', 'obj'. */
export type MorphemeKey = `n:${Noun}` | `v:${Verb}` | `a:${Adjective}` | Affix;

export type GlyphId = string;

/** A noun phrase: one noun, singular or plural (drawn as three of it), optionally big or small. */
export type NP = {noun: Noun; plural: boolean; adj?: Adjective};

/** What a sentence says. Intransitive verbs have no object. `past` is drawn as a past-time marker. */
export type Meaning = {subj: NP; verb: Verb; obj?: NP; past: boolean};

export type Order = 'SVO' | 'SOV' | 'VSO' | 'VOS' | 'OVS' | 'OSV';
export type AffixPos = 'prefix' | 'suffix';

/** A language's grammar. Intransitive sentences keep the relative order of S and V from `order`. */
export type Grammar = {
  order: Order;
  /** Adjective is its own word, placed after (true) or before (false) its noun's word. */
  adjAfter: boolean;
  /** Plural affix on the noun word (closest to the root). */
  plural: AffixPos;
  /** Past-tense affix on the verb word. */
  past: AffixPos;
  /** Object-case affix on the object noun word (outside any plural affix), or none. */
  obj: AffixPos | null;
};

/** One glyph's drawing: SVG path data in a 0..100 box, drawn as strokes in order (for stroke animation). */
export type GlyphShape = {strokes: string[]};

export type Language = {
  seed: number;
  /** The language's name in English, e.g. "Vethic". */
  name: string;
  /** The language's name for itself, romanised, e.g. "vé-thiki". */
  endonym: string;
  grammar: Grammar;
  /** Solution: the glyph that writes each morpheme. A bijection with morphemeOf. */
  glyphOf: Record<MorphemeKey, GlyphId>;
  morphemeOf: Record<GlyphId, MorphemeKey>;
  /** Romanised pronunciation of each morpheme, e.g. "karu" (affixes short, e.g. "-n"). */
  sound: Record<MorphemeKey, string>;
  script: Record<GlyphId, GlyphShape>;
  /** Accent hue for this language's visual identity, 0..360. */
  hue: number;
  /** How the script is written: pen width in glyph-box units (about 6-8) and slant in degrees. */
  scriptStyle?: {strokeWidth: number; slant: number};
};

export type Word = {glyphs: GlyphId[]};
export type Sentence = {meaning: Meaning; words: Word[]};

/** The player's goal: write a sentence (compose glyphs for a scene) or read one (pick its scene). */
export type Task = {kind: 'write'; meaning: Meaning} | {kind: 'read'; words: Word[]; choices: Meaning[]; answer: number};

export type Technique =
  | 'lone' // the only glyph in a sentence not yet explained, so it must be the only unexplained meaning
  | 'cooccur' // a glyph appears in exactly the sentences whose scenes contain a concept
  | 'affix' // a glyph appears exactly on plural nouns / past verbs / objects
  | 'exclude' // all other candidates for a glyph are ruled out
  | 'order' // word order read from a sentence whose roots are known
  | 'adjpos' // adjective position read from a sentence
  | 'affixpos'; // prefix or suffix read from a word

export const TECHNIQUE_RANK: Record<Technique, number> = {lone: 1, cooccur: 2, order: 2, affix: 3, adjpos: 3, affixpos: 3, exclude: 4};

/** Something the reasoning establishes. */
export type Fact =
  | {kind: 'glyph'; glyph: GlyphId; morpheme: MorphemeKey}
  | {kind: 'order'; order: Order}
  | {kind: 'adjAfter'; value: boolean}
  | {kind: 'affixPos'; affix: Affix; pos: AffixPos};

/**
 * One step of human-style reasoning. `text` is plain English with inline tokens the UI renders:
 *   [[g:g3]]    the glyph g3, drawn inline
 *   [[s:2]]     a reference to corpus sentence 2 (0-based; shown to players 1-based), tappable
 *   [[m:n:bird]] a gloss of a morpheme, rendered in italics ("bird")
 * Example: "Only [[s:0]] and [[s:3]] show a [[m:n:bird]], and [[g:g3]] appears in exactly those two."
 */
export type Step = {technique: Technique; fact: Fact; evidence: number[]; text: string};

export type DifficultyLabel = 'Gentle' | 'Steady' | 'Tricky' | 'Fiendish';

export type Puzzle = {
  id: string; // e.g. "daily-2026-12-07" or "practice-3-918273"
  seed: number;
  tier: 1 | 2 | 3 | 4 | 5;
  lang: Language;
  corpus: Sentence[];
  tasks: Task[];
  /** Glyphs that appear in the corpus, in first-appearance order: the player's glossary. */
  glossary: GlyphId[];
  /** Morphemes the player can choose from when assigning a meaning to a glyph (a superset of the answers). */
  candidates: MorphemeKey[];
  difficulty: {score: number; label: DifficultyLabel; techniques: Technique[]; steps: number};
};

/** Which grammar features a tier uses. */
export const TIERS: Record<1 | 2 | 3 | 4 | 5, {orders: Order[] | 'any'; plural: boolean; adj: boolean; past: boolean; obj: boolean; sentences: [number, number]}> = {
  1: {orders: ['SVO'], plural: false, adj: false, past: false, obj: false, sentences: [3, 4]},
  2: {orders: 'any', plural: false, adj: false, past: false, obj: false, sentences: [3, 5]},
  3: {orders: 'any', plural: true, adj: false, past: false, obj: false, sentences: [4, 6]},
  4: {orders: 'any', plural: true, adj: true, past: false, obj: false, sentences: [5, 7]},
  5: {orders: 'any', plural: true, adj: true, past: true, obj: true, sentences: [6, 8]},
};

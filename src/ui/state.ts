/**
 * The player's progress on one puzzle, as plain serialisable data, and the pure rules that change
 * it. No DOM, no engine calls: verdicts come in as arguments, so this is unit-testable.
 */
import {gloss, realizeMorphemes} from '../core/realize';
import type {Fact, GlyphId, MorphemeKey, Puzzle, Word} from '../core/types';

/** How a glyph came to be known; drives the share string. */
export type How = 'reason' | 'hint' | 'claude';

export type Progress = {
  v: 1;
  id: string;
  confirmed: Partial<Record<GlyphId, MorphemeKey>>;
  how: Partial<Record<GlyphId, How>>;
  /** Meanings the engine refused for each glyph, so the chips can show them struck out. */
  refused: Partial<Record<GlyphId, MorphemeKey[]>>;
  /** Grammar facts learned from hints or from watching Claude. */
  facts: Fact[];
  blots: number;
  hints: number;
  elapsedMs: number;
  tasksDone: boolean[];
  /** The write-task draft per task: words of glyphs. */
  drafts: GlyphId[][][];
  solved: boolean;
  /** The player watched Claude's walkthrough before solving. */
  assisted: boolean;
};

export const newProgress = (p: Puzzle): Progress => ({
  v: 1,
  id: p.id,
  confirmed: {},
  how: {},
  refused: {},
  facts: [],
  blots: 0,
  hints: 0,
  elapsedMs: 0,
  tasksDone: p.tasks.map(() => false),
  drafts: p.tasks.map(() => [[]]),
  solved: false,
  assisted: false,
});

/** Accepts a stored progress only if it is for this puzzle and has the right shape. */
export const restoreProgress = (p: Puzzle, raw: unknown): Progress => {
  const fresh = newProgress(p);
  if (!raw || typeof raw !== 'object') return fresh;
  const r = raw as Partial<Progress>;
  if (r.v !== 1 || r.id !== p.id || !Array.isArray(r.tasksDone) || r.tasksDone.length !== p.tasks.length) return fresh;
  const known = new Set(p.glossary);
  const confirmed: Progress['confirmed'] = {};
  for (const [g, k] of Object.entries(r.confirmed ?? {})) if (known.has(g) && p.lang.morphemeOf[g] === k) confirmed[g] = k;
  return {
    ...fresh,
    ...r,
    confirmed,
    drafts: Array.isArray(r.drafts) && r.drafts.length === p.tasks.length ? r.drafts : fresh.drafts,
  } as Progress;
};

export const isKnown = (pr: Progress, g: GlyphId) => pr.confirmed[g] !== undefined;
export const knownCount = (p: Puzzle, pr: Progress) => p.glossary.filter((g) => isKnown(pr, g)).length;

/** Record a correct assignment. Returns false if it was already known. */
export const confirm = (pr: Progress, g: GlyphId, k: MorphemeKey, how: How): boolean => {
  if (pr.confirmed[g]) return false;
  pr.confirmed[g] = k;
  pr.how[g] = how;
  return true;
};

/** Record a refused assignment: one blot per new wrong pairing (repeating it costs nothing). */
export const refuse = (pr: Progress, g: GlyphId, k: MorphemeKey): boolean => {
  const list = (pr.refused[g] ??= []);
  if (list.includes(k)) return false;
  list.push(k);
  pr.blots++;
  return true;
};

export type CandidateState = 'open' | 'refused' | 'taken';

/** The candidate meanings for a glyph, in a stable, meaning-grouped order, each with its state. */
export const candidatesFor = (p: Puzzle, pr: Progress, g: GlyphId): {key: MorphemeKey; state: CandidateState}[] => {
  const taken = new Set(Object.entries(pr.confirmed).filter(([h]) => h !== g).map(([, k]) => k));
  const refused = new Set(pr.refused[g] ?? []);
  return sortMorphemes(p.candidates).map((key) => ({key, state: taken.has(key) ? 'taken' : refused.has(key) ? 'refused' : 'open'}));
};

const GROUP = (k: MorphemeKey) => (k.startsWith('n:') ? 0 : k.startsWith('v:') ? 1 : k.startsWith('a:') ? 2 : 3);
/** Nouns, verbs, adjectives, then grammar; each group in the order the puzzle lists them. */
export const sortMorphemes = (ks: readonly MorphemeKey[]): MorphemeKey[] =>
  ks.map((k, i) => ({k, i})).sort((a, b) => GROUP(a.k) - GROUP(b.k) || a.i - b.i).map((x) => x.k);

/** Display gloss: roots as words, affixes as Leipzig abbreviations (rendered in small caps). */
export const displayGloss = (k: MorphemeKey): {text: string; grammatical: boolean} =>
  k.includes(':') ? {text: gloss(k), grammatical: false} : {text: k === 'plural' ? 'pl' : k === 'past' ? 'pst' : 'obj', grammatical: true};

/** Long name for affixes, for screen readers and captions. */
export const spokenGloss = (k: MorphemeKey) => (k === 'plural' ? 'plural marker' : k === 'past' ? 'past-tense marker' : k === 'obj' ? 'object marker' : gloss(k));

// ---- write-task drafts ------------------------------------------------------------------------

/** Append a glyph to the last word of a draft. */
export const draftAdd = (d: GlyphId[][], g: GlyphId): GlyphId[][] => {
  const out = d.length ? d.map((w) => [...w]) : [[]];
  out[out.length - 1].push(g);
  return out;
};
/** Start a new word, unless the last one is still empty. */
export const draftSpace = (d: GlyphId[][]): GlyphId[][] => (d.length && d[d.length - 1].length === 0 ? d : [...d.map((w) => [...w]), []]);
/** Backspace: remove the last glyph, or the empty last word. Always leaves at least one word. */
export const draftBack = (d: GlyphId[][]): GlyphId[][] => {
  const out = d.map((w) => [...w]);
  const last = out[out.length - 1];
  if (last && last.length) last.pop();
  else out.pop();
  return out.length ? out : [[]];
};
/** Remove one glyph by position; drops the word if it becomes empty (keeping at least one). */
export const draftRemove = (d: GlyphId[][], wi: number, gi: number): GlyphId[][] => {
  const out = d.map((w) => [...w]);
  out[wi]?.splice(gi, 1);
  const kept = out.filter((w, i) => w.length || i === out.length - 1);
  return kept.length ? kept : [[]];
};
/** The draft as engine Words (empty words dropped). */
export const draftWords = (d: GlyphId[][]): Word[] => d.filter((w) => w.length).map((glyphs) => ({glyphs}));

// ---- solving ----------------------------------------------------------------------------------

/** Mark a task done; returns true when this completes the whole puzzle. */
export const completeTask = (pr: Progress, i: number): boolean => {
  pr.tasksDone[i] = true;
  if (pr.tasksDone.every(Boolean) && !pr.solved) {
    pr.solved = true;
    return true;
  }
  return false;
};

/** The words of a task's answer in the language: what the language "speaks" on solve. */
export const answerWords = (p: Puzzle, taskIndex: number): Word[] => {
  const t = p.tasks[taskIndex];
  if (t.kind === 'read') return t.words;
  return realizeMorphemes(p.lang.grammar, t.meaning).map((w) => ({glyphs: w.map((k) => p.lang.glyphOf[k])}));
};

const VOWEL = /[aeiouyəàáâäèéêëìíîïòóôöùúûüāēīōū]/i;

/**
 * Split a romanised word into syllables around its vowel nuclei. Adjacent vowels form one
 * nucleus; one consonant between nuclei starts the next syllable, a cluster splits after its
 * first consonant. Hyphens are dropped. A word with no vowel is one syllable. "karun" → ka, run.
 */
export const syllabify = (word: string): string[] => {
  const s = word.replace(/[-\s]+/g, '');
  if (!s) return [];
  const chars = [...s];
  const isV = chars.map((c) => VOWEL.test(c));
  const nuclei: [number, number][] = [];
  for (let i = 0; i < chars.length; i++) {
    if (!isV[i]) continue;
    const start = i;
    while (i + 1 < chars.length && isV[i + 1]) i++;
    nuclei.push([start, i]);
  }
  if (nuclei.length <= 1) return [s];
  const cuts: number[] = [];
  for (let n = 0; n < nuclei.length - 1; n++) {
    const gap = nuclei[n + 1][0] - nuclei[n][1] - 1; // consonants between the two nuclei
    cuts.push(gap <= 1 ? nuclei[n + 1][0] - gap : nuclei[n][1] + 2);
  }
  const out: string[] = [];
  let from = 0;
  for (const c of cuts) {
    out.push(chars.slice(from, c).join(''));
    from = c;
  }
  out.push(chars.slice(from).join(''));
  return out;
};

/** Syllables to speak, in reading order: each word read with its affixes, then syllabified. */
export const syllablesOf = (p: Puzzle, words: Word[]): string[] => words.flatMap((w) => syllabify(romaniseWord(p, w)));

/** Romanised reading of one word, affixes hyphenated to their root: "karu-n", "ta-karu". */
export const romaniseWord = (p: Puzzle, w: Word): string => {
  const keys = w.glyphs.map((g) => p.lang.morphemeOf[g]);
  const root = keys.findIndex((k) => k?.includes(':'));
  return keys
    .map((k, i) => {
      const s = (p.lang.sound[k] ?? '').replace(/^-+|-+$/g, '');
      if (root < 0 || i === root) return s;
      return i < root ? `${s}-` : `-${s}`;
    })
    .join('')
    .replace(/--+/g, '-');
};

/** Romanised reading of words: "karu-n veshi". */
export const romanise = (p: Puzzle, words: Word[]): string => words.map((w) => romaniseWord(p, w)).join(' ');

/** Grammar facts as one plain sentence each, for the glossary's grammar notes. */
export const describeFact = (f: Fact): string | null => {
  const role = {S: 'subject', V: 'verb', O: 'object'} as const;
  if (f.kind === 'order') {
    const parts = [...f.order].map((c) => role[c as 'S' | 'V' | 'O']);
    return `Word order: ${parts.join(', ')}`;
  }
  if (f.kind === 'adjAfter') return f.value ? 'Adjectives follow their noun' : 'Adjectives come before their noun';
  if (f.kind === 'affixPos') return `The ${spokenGloss(f.affix)} is a ${f.pos}`;
  return null;
};

export const addFact = (pr: Progress, f: Fact) => {
  if (f.kind === 'glyph') return;
  if (!pr.facts.some((x) => JSON.stringify(x) === JSON.stringify(f))) pr.facts.push(f);
};

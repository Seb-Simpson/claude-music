/**
 * Exact uniqueness proof for a puzzle, independent of the human-style solver.
 *
 * Method: enumerate all 144 grammars (6 orders × adjective side × plural side × past side ×
 * object marker none/prefix/suffix). Under a fixed grammar, every corpus meaning realises to a
 * fixed sequence of morpheme slots, so lining those slots up with the actual glyphs either fails
 * (wrong word count or word length, or a glyph/morpheme clash) or yields exactly one
 * glyph↔morpheme bijection. The surviving (grammar, mapping) pairs are every reading of the corpus
 * that a perfect reasoner could still hold. A puzzle is sound iff all of them agree on every
 * glossary glyph and every task answer.
 *
 * What the player may assume, and so what this proof assumes: the grammar lies in that 144-space,
 * each morpheme has exactly one glyph and each glyph one morpheme, the scenes are the meanings, and
 * a read task's inscription is one of its choices. Nothing else (no tier rules, no candidate list).
 */
import {realizeMorphemes, sameWords} from '../core/realize';
import type {AffixPos, Grammar, GlyphId, Language, Meaning, MorphemeKey, Order, Puzzle, Sentence, Word} from '../core/types';

export type Hypothesis = {grammar: Grammar; mapping: Record<GlyphId, MorphemeKey>};

const ORDERS: Order[] = ['SVO', 'SOV', 'VSO', 'VOS', 'OVS', 'OSV'];
const SIDES: AffixPos[] = ['prefix', 'suffix'];

/** Every grammar the game can produce: 144 of them, in a fixed order. */
export const ALL_GRAMMARS: readonly Grammar[] = ORDERS.flatMap((order) =>
  [false, true].flatMap((adjAfter) =>
    SIDES.flatMap((plural) => SIDES.flatMap((past) => [null, ...SIDES].map((obj): Grammar => ({order, adjAfter, plural, past, obj})))),
  ),
);

type Bijection = {g2m: Map<GlyphId, MorphemeKey>; m2g: Map<MorphemeKey, GlyphId>};

/**
 * Extend `b` so that `words` spell the morpheme slots `slots`. Mutates `b`; returns false (leaving
 * `b` partly extended) on any mismatch, so callers that must keep `b` intact pass a copy.
 */
const unify = (words: Word[], slots: MorphemeKey[][], b: Bijection): boolean => {
  if (words.length !== slots.length) return false;
  for (let w = 0; w < words.length; w++) {
    const glyphs = words[w].glyphs;
    if (glyphs.length !== slots[w].length) return false;
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i];
      const m = slots[w][i];
      const hasM = b.g2m.get(g);
      const hasG = b.m2g.get(m);
      if (hasM === undefined && hasG === undefined) {
        b.g2m.set(g, m);
        b.m2g.set(m, g);
      } else if (hasM !== m || hasG !== g) return false;
    }
  }
  return true;
};

const copy = (b: Bijection): Bijection => ({g2m: new Map(b.g2m), m2g: new Map(b.m2g)});
const toBijection = (h: Hypothesis): Bijection => {
  const g2m = new Map(Object.entries(h.mapping) as [GlyphId, MorphemeKey][]);
  return {g2m, m2g: new Map([...g2m].map(([g, m]) => [m, g]))};
};

/**
 * Every (grammar, mapping) pair under which the corpus is written exactly as given.
 *
 * Inputs actually read: each sentence's `meaning` and `words`, nothing more. `lang` is part of the
 * agreed API but is not read at all; it is typed as `Pick<Language, 'script'>` so that the solution
 * fields (`grammar`, `glyphOf`, `morphemeOf`) are not even visible here. The mapping of each
 * hypothesis covers exactly the glyphs that occur in the corpus.
 */
export function consistentHypotheses(_lang: Pick<Language, 'script'>, corpus: Sentence[]): Hypothesis[] {
  const out: Hypothesis[] = [];
  for (const grammar of ALL_GRAMMARS) {
    const b: Bijection = {g2m: new Map(), m2g: new Map()};
    if (corpus.every((s) => unify(s.words, realizeMorphemes(grammar, s.meaning), b))) {
      out.push({grammar, mapping: Object.fromEntries(b.g2m)});
    }
  }
  return out;
}

/** Write a meaning under a hypothesis, or list the morphemes it has no glyph for. */
export const writeUnder = (h: Hypothesis, m: Meaning): {words: Word[]} | {missing: MorphemeKey[]} => {
  const inverse = new Map(Object.entries(h.mapping).map(([g, k]) => [k, g]));
  const slots = realizeMorphemes(h.grammar, m);
  const missing = [...new Set(slots.flat().filter((k) => !inverse.has(k)))];
  if (missing.length) return {missing};
  return {words: slots.map((w) => ({glyphs: w.map((k) => inverse.get(k)!)}))};
};

/**
 * Which choices an inscription could be, under a hypothesis. A glyph unseen in the corpus may
 * stand for a morpheme unseen in the corpus (a reader can get there by elimination), so matching
 * may extend the bijection, but never contradict it.
 */
export const readUnder = (h: Hypothesis, words: Word[], choices: Meaning[]): number[] => {
  const base = toBijection(h);
  return choices.flatMap((c, i) => (unify(words, realizeMorphemes(h.grammar, c), copy(base)) ? [i] : []));
};

const sameGrammar = (a: Grammar, b: Grammar) =>
  a.order === b.order && a.adjAfter === b.adjAfter && a.plural === b.plural && a.past === b.past && a.obj === b.obj;

/** The grammar features on which the hypotheses disagree, e.g. "order SVO|SOV, plural prefix|suffix". */
export const grammarSpread = (hs: Hypothesis[]): string => {
  const keys: (keyof Grammar)[] = ['order', 'adjAfter', 'plural', 'past', 'obj'];
  const parts = keys.flatMap((k) => {
    const vals = [...new Set(hs.map((h) => String(h.grammar[k])))];
    return vals.length > 1 ? [`${k} ${vals.join('|')}`] : [];
  });
  return parts.length ? parts.join(', ') : 'grammar fixed';
};

const wordsKey = (ws: Word[]) => ws.map((w) => w.glyphs.join(' ')).join(' / ');

/**
 * Prove (or refute) that a puzzle has exactly one answer. `problems` is empty iff `ok`; each
 * problem says what is undetermined and why. Beyond the proof itself, this also cross-checks the
 * puzzle against its own solution (the true language must be among the hypotheses, the glossary
 * must be the corpus glyphs, candidates must include every answer, stored answers must be the
 * proven ones), since a sound proof of the wrong answer is still a broken puzzle.
 */
export function verifyPuzzle(p: Puzzle): {ok: boolean; hypotheses: number; problems: string[]} {
  const problems: string[] = [];
  const hs = consistentHypotheses(p.lang, p.corpus);
  if (!hs.length) problems.push('No grammar and glyph mapping explains the corpus.');

  // Cross-check against the solution (allowed here: this part is validation, not the proof).
  const {grammar, morphemeOf} = p.lang;
  const corpusGlyphs = [...new Set(p.corpus.flatMap((s) => s.words.flatMap((w) => w.glyphs)))];
  const isTrue = (h: Hypothesis) => sameGrammar(h.grammar, grammar) && corpusGlyphs.every((g) => h.mapping[g] === morphemeOf[g]);
  if (hs.length && !hs.some(isTrue)) problems.push("The puzzle's own language is not among the consistent readings: the corpus is not written in it.");
  if (p.glossary.length !== corpusGlyphs.length || corpusGlyphs.some((g) => !p.glossary.includes(g))) {
    problems.push(`Glossary [${p.glossary.join(' ')}] is not the set of corpus glyphs [${corpusGlyphs.join(' ')}].`);
  }
  const missingCandidates = p.glossary.map((g) => morphemeOf[g]).filter((k) => !p.candidates.includes(k));
  if (missingCandidates.length) problems.push(`Candidates lack the answers ${missingCandidates.join(', ')}.`);

  if (hs.length) {
    // Every glossary glyph must mean the same thing in every reading.
    for (const g of p.glossary) {
      const readings = [...new Set(hs.map((h) => h.mapping[g] ?? '?'))];
      if (readings.length > 1) problems.push(`Glyph ${g} is undetermined: it could be ${readings.join(' or ')} (${grammarSpread(hs)}).`);
    }

    p.tasks.forEach((t, i) => {
      if (t.kind === 'write') {
        const results = hs.map((h) => writeUnder(h, t.meaning));
        const missing = [...new Set(results.flatMap((r) => ('missing' in r ? r.missing : [])))];
        if (missing.length) problems.push(`Task ${i}: no glyph is known for ${missing.join(', ')} in some reading.`);
        const answers = [...new Set(results.flatMap((r) => ('words' in r ? [wordsKey(r.words)] : [])))];
        if (answers.length > 1) problems.push(`Task ${i}: readings write it ${answers.length} different ways (${grammarSpread(hs)}): ${answers.join(' ; ')}.`);
        // The proven answer must be what the game will accept (checkTask compares with realize()).
        if (!missing.length && answers.length === 1) {
          const truth = realizeMorphemes(grammar, t.meaning).map((w) => ({glyphs: w.map((k) => p.lang.glyphOf[k])}));
          const proven = (results[0] as {words: Word[]}).words;
          if (!sameWords(proven, truth)) problems.push(`Task ${i}: the proven answer ${wordsKey(proven)} differs from the stored one ${wordsKey(truth)}.`);
        }
      } else {
        const matches = hs.map((h) => readUnder(h, t.words, t.choices));
        const bad = matches.filter((m) => m.length !== 1);
        const picks = [...new Set(matches.map((m) => m.join(',')))];
        if (bad.length) problems.push(`Task ${i}: in ${bad.length} of ${hs.length} readings the inscription fits ${bad[0].length === 0 ? 'no choice' : `choices ${bad[0].join(', ')}`}.`);
        else if (picks.length > 1) problems.push(`Task ${i}: readings disagree on the choice (${picks.join(' vs ')}; ${grammarSpread(hs)}).`);
        else if (Number(picks[0]) !== t.answer) problems.push(`Task ${i}: the proven choice ${picks[0]} is not the stored answer ${t.answer}.`);
      }
    });
  }

  return {ok: problems.length === 0, hypotheses: hs.length, problems};
}

/**
 * Development fixtures: a throwaway language builder and a fixed sample puzzle, so every team can
 * work before the real generators exist. Not shipped in the final game's logic paths.
 */
import type {Engine, LanguageFactory} from './engine';
import {gloss, realize, sameWords} from './realize';
import {Rng} from './rng';
import {ADJECTIVES, type GlyphShape, type MorphemeKey, NOUNS, type Order, type Puzzle, VERBS} from './types';

const ALL: MorphemeKey[] = [...NOUNS.map((n) => `n:${n}` as const), ...VERBS.map((v) => `v:${v}` as const), ...ADJECTIVES.map((a) => `a:${a}` as const), 'plural', 'past', 'obj'];
const ORDERS: Order[] = ['SVO', 'SOV', 'VSO', 'VOS', 'OVS', 'OSV'];

const placeholderGlyph = (rng: Rng, affix: boolean): GlyphShape => {
  const n = affix ? 1 : rng.int(2, 3);
  const pt = () => `${rng.int(15, 85)} ${rng.int(15, 85)}`;
  return {strokes: Array.from({length: n}, () => `M ${pt()} Q ${pt()} ${pt()}`)};
};

export const testLanguage: LanguageFactory = (seed, c = {}) => {
  const rng = new Rng(seed);
  const grammar = {
    order: c.order ?? rng.pick(ORDERS),
    adjAfter: rng.chance(0.5),
    plural: rng.pick(['prefix', 'suffix'] as const),
    past: rng.pick(['prefix', 'suffix'] as const),
    obj: c.obj === false ? null : rng.pick(['prefix', 'suffix'] as const),
  };
  const ids = rng.shuffle(ALL.map((_, i) => `g${i}`));
  const glyphOf = {} as Record<MorphemeKey, string>;
  const morphemeOf: Record<string, MorphemeKey> = {};
  const script: Record<string, GlyphShape> = {};
  const sound = {} as Record<MorphemeKey, string>;
  ALL.forEach((k, i) => {
    glyphOf[k] = ids[i];
    morphemeOf[ids[i]] = k;
    script[ids[i]] = placeholderGlyph(rng, !k.includes(':'));
    sound[k] = k.includes(':') ? gloss(k).slice(0, 3) + 'a' : '-' + k[0];
  });
  return {seed, name: 'Testish', endonym: 'tes-ti', grammar, glyphOf, morphemeOf, sound, script, hue: rng.int(0, 359)};
};

/** A fixed tier-4 puzzle: 5 sentences, adjectives and plurals, verb-final order. */
export const samplePuzzle = (): Puzzle => {
  const lang = testLanguage(7, {order: 'SOV', obj: false});
  lang.grammar.adjAfter = true;
  const S = (subj: string, verb: string, obj?: string, o: {sp?: boolean; op?: boolean; sa?: 'big' | 'small'; oa?: 'big' | 'small'} = {}) => {
    const meaning = {
      subj: {noun: subj as never, plural: !!o.sp, adj: o.sa},
      verb: verb as never,
      obj: obj ? {noun: obj as never, plural: !!o.op, adj: o.oa} : undefined,
      past: false,
    };
    return {meaning, words: realize(lang, meaning)};
  };
  const corpus = [
    S('cat', 'see', 'bird'),
    S('bird', 'eat', 'fish', {sp: true}),
    S('cat', 'chase', 'fish', {sa: 'big'}),
    S('dog', 'sleep', undefined, {sp: true}),
    S('dog', 'see', 'cat', {oa: 'small'}),
  ];
  const target = {subj: {noun: 'dog' as const, plural: false, adj: 'big' as const}, verb: 'chase' as const, obj: {noun: 'bird' as const, plural: true}, past: false};
  const glossary = [...new Set(corpus.flatMap((s) => s.words.flatMap((w) => w.glyphs)))];
  return {
    id: 'sample',
    seed: 7,
    tier: 4,
    lang,
    corpus,
    tasks: [{kind: 'write', meaning: target}],
    glossary,
    candidates: glossary.map((g) => lang.morphemeOf[g]),
    difficulty: {score: 40, label: 'Steady', techniques: ['cooccur', 'lone', 'order', 'affix', 'adjpos'], steps: 9},
  };
};

/** A fake engine over the sample puzzle, good enough to build the interface against. */
export const fixtureEngine: Engine = {
  daily: () => samplePuzzle(),
  practice: () => samplePuzzle(),
  tutorial: () => samplePuzzle(),
  solveSteps: (p) =>
    p.glossary.map((g, i) => ({
      technique: 'cooccur' as const,
      fact: {kind: 'glyph' as const, glyph: g, morpheme: p.lang.morphemeOf[g]},
      evidence: [i % p.corpus.length],
      text: `[[g:${g}]] appears in [[s:${i % p.corpus.length}]], whose scene shows [[m:${p.lang.morphemeOf[g]}]].`,
    })),
  nextHint: (p, confirmed, _noted) => fixtureEngine.solveSteps(p).find((s) => s.fact.kind === 'glyph' && !confirmed[s.fact.glyph]) ?? null,
  checkGuess: (p, g, k) => (p.lang.morphemeOf[g] === k ? {ok: true} : {ok: false, reason: `[[s:0]] contains [[g:${g}]] but its scene has no [[m:${k}]].`}),
  checkTask: (p, i, answer) => {
    const t = p.tasks[i];
    if (t.kind === 'write') return Array.isArray(answer) && sameWords(answer, realize(p.lang, t.meaning)) ? {ok: true} : {ok: false, reason: 'Not quite: compare the word order in [[s:1]].'};
    return answer === t.answer ? {ok: true} : {ok: false, reason: 'Not that one.'};
  },
};

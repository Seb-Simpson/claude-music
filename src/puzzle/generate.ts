/**
 * Puzzle generator. Recipe, per seed:
 *  1. Make the language (tier 1 forces SVO; only tier 5 marks objects).
 *  2. Choose the task first: a new transitive scene using the tier's features (plural, adjective,
 *     past tense), and sometimes a read task too.
 *  3. Pick a small vocabulary: the task's words plus one or two extras, and a pool of sensible
 *     scenes over it (never the task, never a near-copy of it).
 *  4. Grow the corpus greedily: add the scene that leaves the least unproven, according to a fast
 *     sound reasoner (quick.ts), until the exact proof (verify.ts) and the human-style reasoner
 *     both succeed.
 *  5. Prune: drop every sentence the puzzle doesn't need, for elegance; pad to the tier's minimum.
 *  6. Grade difficulty from the reasoner's trace.
 * Any failed attempt retries with a derived seed (same language); an unsound puzzle is never
 * returned. Everything is a pure function of (seed, tier, makeLanguage).
 */
import type {LanguageFactory} from '../core/engine';
import {morphemesOf, realize, sameMeaning} from '../core/realize';
import {hashString, Rng} from '../core/rng';
import {
  ADJECTIVES,
  type Adjective,
  ANIMATE,
  type DifficultyLabel,
  type Language,
  type Meaning,
  type MorphemeKey,
  type NP,
  type Noun,
  type Order,
  NOUNS,
  type Puzzle,
  type Sentence,
  type Step,
  type Task,
  TECHNIQUE_RANK,
  type Technique,
  TIERS,
  type Verb,
  VERBS,
} from '../core/types';
import {quickNeeded, quickReason, quickRemaining, sceneMorphemes} from './quick';
import {solveSteps} from './reasoner';
import {canDo, isIntransitive, objectsFor, sensible} from './semantics';
import {consistentHypotheses, verifyPuzzle} from './verify';

export type Tier = 1 | 2 | 3 | 4 | 5;
/** `order` pins the word order (the tutorials use it); otherwise the tier decides. */
export type MakePuzzleOpts = {id: string; seed: number; tier: Tier; makeLanguage: LanguageFactory; order?: Order};

const MAX_ATTEMPTS = 40;
const REPAIR_SHORTLIST = 6;
/** Canonical morpheme order for the candidate chips (fixed, so it leaks nothing). */
const CANON: MorphemeKey[] = [...NOUNS.map((n) => `n:${n}` as const), ...VERBS.map((v) => `v:${v}` as const), ...ADJECTIVES.map((a) => `a:${a}` as const), 'plural', 'past', 'obj'];

export const languageFor = (seed: number, tier: Tier, makeLanguage: LanguageFactory, order?: Order): Language =>
  makeLanguage(seed, tier === 1 ? {order: 'SVO', obj: false} : order ? {order, obj: tier >= 5} : {obj: tier >= 5});

/** Running totals for diagnostics: how often attempts fail, and why. */
export const generatorStats = {puzzles: 0, attempts: 0, failures: {} as Record<string, number>};

export function makePuzzle(opts: MakePuzzleOpts): Puzzle {
  const lang = languageFor(opts.seed, opts.tier, opts.makeLanguage, opts.order);
  const failures: string[] = [];
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const rng = new Rng(hashString(`glossa:${opts.seed}:${opts.tier}:${attempt}`));
    const p = attemptPuzzle(opts, lang, rng);
    if (typeof p !== 'string') {
      generatorStats.attempts += attempt + 1;
      generatorStats.puzzles++;
      for (const f of failures) generatorStats.failures[f] = (generatorStats.failures[f] ?? 0) + 1;
      return p;
    }
    failures.push(p);
  }
  throw new Error(`No sound puzzle for seed ${opts.seed} at tier ${opts.tier} after ${MAX_ATTEMPTS} attempts (${failures.join(', ')})`);
}

/**
 * Build a puzzle around fixed scenes (used by the tutorials, whose scenes are hand-authored).
 * Returns null if the scenes don't make a sound puzzle that the reasoner completes.
 */
export function puzzleFromScenes(id: string, seed: number, tier: Tier, lang: Language, scenes: Meaning[], tasks: Task[]): Puzzle | null {
  const corpus = scenes.map((meaning) => ({meaning, words: realize(lang, meaning)}));
  const p = assemble(id, seed, tier, lang, corpus, tasks);
  const steps = judged(p);
  if (!steps) return null;
  p.difficulty = grade(steps, p.corpus.length);
  return p;
}

// ---------------------------------------------------------------------------------------------
// One attempt

/** One try: a puzzle, or why it failed (for diagnostics and the seed sweep). */
function attemptPuzzle({id, seed, tier}: MakePuzzleOpts, lang: Language, rng: Rng): Puzzle | string {
  const spec = TIERS[tier];
  const [minS, maxS] = spec.sentences;
  const task = pickTask(rng, tier);
  const vocab = pickVocab(rng, tier, task);
  const pool = makePool(rng, tier, vocab, task, lang);
  if (pool.length < minS + 2) return 'small pool';
  const objMarked = !!lang.grammar.obj;
  const writeTask: Task = {kind: 'write', meaning: task};
  const taskKs = sceneMorphemes(task, objMarked);

  // --- 4. Grow.
  let corpus: Sentence[] = [];
  const cap = maxS + 2;
  const proxyLeft = (c: Sentence[]) => {
    const scenes = new Set(c.flatMap((s) => sceneMorphemes(s.meaning, objMarked)));
    const uncovered = taskKs.filter((k) => !scenes.has(k)).length;
    const cands = [...scenes];
    const r = quickReason(c, cands);
    return quickRemaining(r, quickNeeded(glossaryOf(c), [writeTask], objMarked)) + 2 * uncovered;
  };
  while (corpus.length < cap) {
    if (corpus.length >= 2 && proxyLeft(corpus) === 0) break;
    let best: Sentence | null = null;
    let bestScore = -Infinity;
    for (const s of pool) {
      if (corpus.includes(s)) continue;
      const score = -proxyLeft([...corpus, s]) - variety(corpus, s) + rng.next() * 0.6;
      if (score > bestScore) (bestScore = score), (best = s);
    }
    if (!best) return 'no candidate';
    corpus.push(best);
  }

  // --- Repair: if the real judges disagree with the proxy, add what helps them most.
  const tasksNow = (c: Sentence[]) => assemble(id, seed, tier, lang, c, [writeTask]);
  while (!judge(tasksNow(corpus))) {
    if (corpus.length >= cap) return 'cap reached';
    // The real reasoner is costly, so only the proxy's best few candidates are tried with it.
    const shortlist = pool
      .filter((s) => !corpus.includes(s))
      .map((s) => ({s, proxy: proxyLeft([...corpus, s]) + variety(corpus, s) + rng.next() * 0.5}))
      .sort((a, b) => a.proxy - b.proxy)
      .slice(0, REPAIR_SHORTLIST);
    if (!shortlist.length) return 'pool exhausted';
    const ranked = shortlist.map(({s}) => ({s, left: realLeft(tasksNow([...corpus, s])) + rng.next() * 0.5}));
    ranked.sort((a, b) => a.left - b.left);
    corpus.push(ranked[0].s);
  }

  // --- 5. Prune: try to drop sentences, those that bring in the most non-task words first.
  const extraness = (s: Sentence) => sceneMorphemes(s.meaning, objMarked).filter((k) => !taskKs.includes(k)).length + rng.next() * 0.5;
  for (const s of [...corpus].sort((a, b) => extraness(b) - extraness(a))) {
    if (corpus.length <= minS) break;
    const without = corpus.filter((x) => x !== s);
    if (judge(tasksNow(without))) corpus = without;
  }
  // Pad to the tier's minimum, preferring scenes that add no new glyphs.
  while (corpus.length < minS) {
    const have = new Set(corpus.flatMap((s) => sceneMorphemes(s.meaning, objMarked)));
    const rest = pool.filter((s) => !corpus.includes(s));
    rest.sort((a, b) => newMorphemes(a, have, objMarked) + variety(corpus, a) - newMorphemes(b, have, objMarked) - variety(corpus, b));
    const pick = rest.find((s) => judge(tasksNow([...corpus, s])));
    if (!pick) return 'cannot pad';
    corpus.push(pick);
  }
  if (corpus.length > maxS) return 'too many sentences';
  // Taste gate: at most two intransitive sentences, and never most of the page.
  const intransitive = corpus.filter((s) => !s.meaning.obj).length;
  if (intransitive > 2 || intransitive * 2 > corpus.length) return 'too many intransitive';
  if (!nestingShown(corpus, task, lang)) return 'nesting unshown';
  // Present the corpus in a pleasant order: a gentle opening (shortest first), then the rest.
  corpus = orderCorpus(corpus, rng);

  // --- Optional read task (tiers 2+), offered as a warm-up before the write task.
  let p = tasksNow(corpus);
  let steps = judged(p);
  if (!steps) return 'final judge';
  if (tier >= 2 && rng.chance(0.3)) {
    const read = makeReadTask(rng, tier, corpus, task, lang);
    if (read) {
      const withRead = assemble(id, seed, tier, lang, corpus, [read, writeTask]);
      const readSteps = judged(withRead);
      if (readSteps) (p = withRead), (steps = readSteps);
    }
  }
  p.difficulty = grade(steps, p.corpus.length);
  return p;
}

// ---------------------------------------------------------------------------------------------
// Task, vocabulary and scene pool

const np = (noun: Noun, plural: boolean, adj?: Adjective): NP => (adj ? {noun, plural, adj} : {noun, plural});

/** The write task: a transitive scene exercising the tier's newest feature. */
function pickTask(rng: Rng, tier: Tier): Meaning {
  // Favour the livelier verbs; "see" goes with anything and is less charming.
  const verb = rng.pick(['eat', 'eat', 'chase', 'chase', 'carry', 'carry', 'see'] as Verb[]);
  const subj = rng.pick(ANIMATE.filter((s) => canDo(verb, s)));
  const obj = rng.pick(objectsFor(verb, subj));
  let sp = false, op = false;
  let sa: Adjective | undefined, oa: Adjective | undefined;
  const plural = tier === 3 || (tier === 4 && rng.chance(0.5)) || (tier === 5 && rng.chance(0.4));
  if (plural) {
    if (rng.chance(0.5)) sp = true;
    else op = true;
    if (tier === 3 && rng.chance(0.15)) sp = op = true;
  }
  const adj = tier === 4 || (tier === 5 && rng.chance(0.4));
  if (adj) {
    if (rng.chance(0.5)) sa = rng.pick(ADJECTIVES);
    else oa = rng.pick(ADJECTIVES);
  }
  return {subj: np(subj, sp, sa), verb, obj: np(obj, op, oa), past: tier === 5};
}

type Vocab = {nouns: Noun[]; verbs: Verb[]; adjs: Adjective[]};

function pickVocab(rng: Rng, tier: Tier, task: Meaning): Vocab {
  const nouns: Noun[] = [task.subj.noun, task.obj!.noun];
  const verbs: Verb[] = [task.verb];
  // Extras are picked in proportion to how many usable scenes they open up, so the semantics
  // table never leaves the corpus with nothing to say.
  const weighted = <T>(opts: T[], score: (x: T) => number): T | undefined => {
    const ws = opts.map((x) => score(x) + 0.05);
    let r = rng.next() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts.length; i++) if ((r -= ws[i]) < 0) return opts[i];
    return opts[opts.length - 1];
  };
  const with_ = (ns: Noun[], vs: Verb[]) => baseScenes({nouns: ns, verbs: vs, adjs: []}, task).length;
  const addNoun = (animate: boolean) => {
    const n = weighted((animate ? ANIMATE : NOUNS).filter((x) => !nouns.includes(x)), (x) => with_([...nouns, x], verbs));
    if (n) nouns.push(n);
  };
  const addVerb = () => {
    // An intransitive verb (sleep, sing) half the time: they make gentle sentences.
    const intr = rng.chance(0.5);
    let opts = VERBS.filter((v) => !verbs.includes(v) && isIntransitive(v) === intr);
    if (!opts.length) opts = VERBS.filter((v) => !verbs.includes(v));
    const v = weighted(opts, (x) => with_(nouns, [...verbs, x]));
    if (v) verbs.push(v);
  };
  addVerb();
  addNoun(true);
  if (rng.chance([0, 0.25, 0.7, 0.55, 0.6, 0.6][tier])) addNoun(false);
  if (tier >= 2 && rng.chance(tier === 2 ? 0.4 : 0.35)) addVerb();
  // Never too few scenes to choose from.
  const need = TIERS[tier].sentences[0] + 3;
  while (with_(nouns, verbs) < need && nouns.length < 6) addNoun(rng.chance(0.7));
  const adjs = [task.subj.adj, task.obj!.adj].filter((a): a is Adjective => !!a);
  if (tier >= 4 && (adjs.length === 0 ? rng.chance(tier === 5 ? 0.3 : 1) : rng.chance(0.3))) {
    const other = ADJECTIVES.filter((a) => !adjs.includes(a));
    if (other.length) adjs.push(rng.pick(other));
  }
  return {nouns, verbs, adjs};
}

/** Plain scenes (no plurals, adjectives or tense) over a vocabulary, minus any too close to the task. */
function baseScenes(v: Vocab, task: Meaning): Meaning[] {
  const out: Meaning[] = [];
  for (const verb of v.verbs)
    for (const subj of v.nouns) {
      if (!canDo(verb, subj)) continue;
      if (isIntransitive(verb)) out.push({subj: {noun: subj, plural: false}, verb, past: false});
      else for (const obj of v.nouns) if (objectsFor(verb, subj).includes(obj)) out.push({subj: {noun: subj, plural: false}, verb, obj: {noun: obj, plural: false}, past: false});
    }
  // Plain scenes too close to a plain task are kept at higher tiers, where features may separate them.
  return out.filter((m) => !tooClose(m, task) || task.subj.plural || task.obj?.plural || task.subj.adj || task.obj?.adj || task.past);
}

/** How many meaning slots differ, and whether any root (noun, verb, adjective identity) does. */
export function difference(a: Meaning, b: Meaning): {slots: number; root: boolean} {
  let slots = 0, root = false;
  const cmp = (x: unknown, y: unknown, isRoot: boolean) => {
    if (x !== y) (slots++, (root ||= isRoot));
  };
  cmp(a.subj.noun, b.subj.noun, true);
  cmp(a.subj.plural, b.subj.plural, false);
  cmp(a.subj.adj, b.subj.adj, true);
  cmp(a.verb, b.verb, true);
  cmp(a.obj?.noun, b.obj?.noun, true);
  cmp(!!a.obj?.plural, !!b.obj?.plural, false);
  cmp(a.obj?.adj, b.obj?.adj, true);
  cmp(a.past, b.past, false);
  return {slots, root};
}

/** A corpus scene may not give the task away: it must differ in 2+ slots, at least one a word. */
export const tooClose = (scene: Meaning, task: Meaning) => {
  const d = difference(scene, task);
  return d.slots < 2 || !d.root;
};

function makePool(rng: Rng, tier: Tier, v: Vocab, task: Meaning, lang: Language): Sentence[] {
  const spec = TIERS[tier];
  const bases = baseScenes(v, task);
  const out: Meaning[] = [];
  for (const b of rng.shuffle(bases)) {
    for (let k = 0; k < (tier >= 3 ? 3 : 1); k++) {
      const m: Meaning = JSON.parse(JSON.stringify(b));
      if (spec.plural) {
        m.subj.plural = rng.chance(0.35);
        if (m.obj) m.obj.plural = rng.chance(0.35);
      }
      if (spec.adj && v.adjs.length && rng.chance(0.4)) {
        const target = m.obj && rng.chance(0.5) ? m.obj : m.subj;
        target.adj = rng.pick(v.adjs);
      }
      if (spec.past) m.past = rng.chance(0.5);
      if (!sensible(m) || tooClose(m, task) || out.some((o) => sameMeaning(o, m))) continue;
      out.push(m);
    }
  }
  return out.slice(0, 48).map((meaning) => ({meaning, words: realize(lang, meaning)}));
}

/**
 * A taste penalty that keeps corpora lively: repeating a verb, or piling up intransitive
 * sentences ("the cat sleeps", "the dog sleeps", ...), makes a dull page even when it is logical.
 */
function variety(corpus: Sentence[], s: Sentence): number {
  const m = s.meaning;
  let pen = 0;
  for (const c of corpus) {
    if (c.meaning.verb === m.verb) pen += 0.45;
    if (!c.meaning.obj && !m.obj) pen += 0.9;
    if (c.meaning.subj.noun === m.subj.noun) pen += 0.2;
  }
  if (!m.obj) pen += 0.3;
  return pen;
}

/**
 * When plural and object marks sit on the same side of a noun, which one goes outside is a fixed
 * rule (object outside) that only a corpus word with both can show. Neither the proof nor the
 * reasoner models that rule, so the generator guarantees the evidence whenever a task needs it.
 */
export const nestingShown = (corpus: Sentence[], m: Meaning, lang: Language) =>
  !(m.obj?.plural && lang.grammar.obj && lang.grammar.obj === lang.grammar.plural) || corpus.some((s) => s.meaning.obj?.plural);

const newMorphemes = (s: Sentence, have: Set<MorphemeKey>, objMarked: boolean) => sceneMorphemes(s.meaning, objMarked).filter((k) => !have.has(k)).length;

/** Shortest sentences first (a gentle way in), ties broken by the seed. */
function orderCorpus(c: Sentence[], rng: Rng): Sentence[] {
  const key = new Map(c.map((s) => [s, s.words.flatMap((w) => w.glyphs).length + rng.next() * 2.5]));
  return [...c].sort((a, b) => key.get(a)! - key.get(b)!);
}

/**
 * A read task: an inscription for a new scene, with 3 or 4 choices that differ from it in a
 * meaningful way (who does it to whom, how many, which action, when, what size).
 */
function makeReadTask(rng: Rng, tier: Tier, corpus: Sentence[], write: Meaning, lang: Language): Task | null {
  const objMarked = !!lang.grammar.obj;
  const known = new Set(corpus.flatMap((s) => sceneMorphemes(s.meaning, objMarked)));
  const fits = (m: Meaning) => sensible(m) && morphemesOf(m, lang.grammar).every((k) => known.has(k));
  const nouns = NOUNS.filter((n) => known.has(`n:${n}`));
  const verbs = VERBS.filter((v) => known.has(`v:${v}`) && !isIntransitive(v));
  // Candidate answers: transitive scenes over corpus words, new to the puzzle.
  const answers: Meaning[] = [];
  for (const verb of verbs)
    for (const s of nouns)
      for (const o of objectsFor(verb, s)) {
        if (!nouns.includes(o)) continue;
        const m: Meaning = {subj: {noun: s, plural: false}, verb, obj: {noun: o, plural: false}, past: false};
        if (known.has('plural') && rng.chance(0.5)) (rng.chance(0.5) ? m.subj : m.obj!).plural = true;
        if (known.has('past')) m.past = rng.chance(0.5);
        if (fits(m) && !sameMeaning(m, write) && !corpus.some((c) => sameMeaning(c.meaning, m))) answers.push(m);
      }
  if (!answers.length) return null;
  const answer = rng.pick(answers.filter((m) => nestingShown(corpus, m, lang)));
  if (!answer) return null;
  const variants: Meaning[] = [];
  const clone = (): Meaning => JSON.parse(JSON.stringify(answer));
  const swapped = clone();
  [swapped.subj, swapped.obj] = [answer.obj!, answer.subj];
  variants.push(swapped);
  for (const v of verbs) if (v !== answer.verb) variants.push({...clone(), verb: v});
  for (const n of nouns) {
    if (n !== answer.subj.noun && n !== answer.obj!.noun) {
      const a = clone(); a.obj!.noun = n; variants.push(a);
      const b = clone(); b.subj.noun = n; variants.push(b);
    }
  }
  if (known.has('plural')) {
    const a = clone(); a.subj.plural = !a.subj.plural; variants.push(a);
    const b = clone(); b.obj!.plural = !b.obj!.plural; variants.push(b);
  }
  if (known.has('past')) variants.push({...clone(), past: !answer.past});
  const distractors: Meaning[] = [];
  // Always include the role swap when it is sensible: it tests word order, the heart of a read.
  for (const d of [variants[0], ...rng.shuffle(variants.slice(1))]) {
    if (distractors.length >= (tier >= 4 ? 3 : 2)) break;
    if (fits(d) && !sameMeaning(d, answer) && !distractors.some((x) => sameMeaning(x, d))) distractors.push(d);
  }
  if (distractors.length < 2) return null;
  const choices = rng.shuffle([answer, ...distractors]);
  return {kind: 'read', words: realize(lang, answer), choices, answer: choices.indexOf(answer)};
}

// ---------------------------------------------------------------------------------------------
// Assembly, judging and grading

const glossaryOf = (corpus: Sentence[]) => [...new Set(corpus.flatMap((s) => s.words.flatMap((w) => w.glyphs)))];

function assemble(id: string, seed: number, tier: Tier, lang: Language, corpus: Sentence[], tasks: Task[]): Puzzle {
  const shown = new Set(corpus.flatMap((s) => morphemesOf(s.meaning, lang.grammar)));
  return {
    id,
    seed,
    tier,
    lang,
    corpus,
    tasks,
    glossary: glossaryOf(corpus),
    candidates: CANON.filter((k) => shown.has(k)),
    difficulty: {score: 0, label: 'Gentle', techniques: [], steps: 0},
  };
}

/** Sound (exactly one answer) and fair (the human-style reasoner gets there without guessing). */
export const judge = (p: Puzzle) => judged(p) !== null;

/** As `judge`, returning the reasoning trace of a puzzle that passes (null if it doesn't). */
function judged(p: Puzzle): Step[] | null {
  if (!verifyPuzzle(p).ok) return null;
  const r = solveSteps(p);
  return r.complete ? r.steps : null;
}

/** How far from done a corpus is, by the real judges: readings left plus facts unproven. */
function realLeft(p: Puzzle): number {
  const hs = consistentHypotheses(p.lang, p.corpus).length;
  const r = solveSteps(p);
  return Math.max(0, hs - 1) * 0.5 + (r.complete ? 0 : p.glossary.length + 3 - r.facts.length);
}


/**
 * Difficulty from the reasoning trace. Each step costs its technique's rank (lone 1 … exclude 4);
 * steps that need many sentences at once cost a little more; so does sheer corpus size. The
 * score is scaled to roughly 0..100.
 */
export function grade(steps: Step[], corpusSize: number): Puzzle['difficulty'] {
  let raw = 0;
  for (const s of steps) raw += TECHNIQUE_RANK[s.technique] + 0.5 * Math.max(0, s.evidence.length - 2);
  const hardest = Math.max(0, ...steps.map((s) => TECHNIQUE_RANK[s.technique]));
  raw += corpusSize + 2 * hardest;
  // An order unlike English (anything but doer-action-object) is harder to see through.
  if (steps.some((s) => s.fact.kind === 'order' && s.fact.order !== 'SVO')) raw += 3;
  const score = Math.round(Math.min(100, raw * 1.6));
  const techniques = [...new Set(steps.map((s) => s.technique))] as Technique[];
  return {score, label: labelFor(score), techniques, steps: steps.length};
}

export const LABEL_THRESHOLDS: [number, DifficultyLabel][] = [
  [31, 'Gentle'],
  [47, 'Steady'],
  [70, 'Tricky'],
  [Infinity, 'Fiendish'],
];
const labelFor = (score: number): DifficultyLabel => LABEL_THRESHOLDS.find(([t]) => score < t)![1];

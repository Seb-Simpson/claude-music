import fc from 'fast-check';
import {describe, expect, it} from 'vitest';
import {samplePuzzle, testLanguage} from '../src/core/fixture';
import {realize, realizeMorphemes} from '../src/core/realize';
import {Rng} from '../src/core/rng';
import {
  ADJECTIVES,
  ANIMATE,
  type Fact,
  type Grammar,
  INTRANSITIVE,
  type Meaning,
  type MorphemeKey,
  type NP,
  type Noun,
  NOUNS,
  type Order,
  type Puzzle,
  type Step,
  TIERS,
  type Verb,
  VERBS,
} from '../src/core/types';
import {explainWrongGuess, layout, neededFacts, nextHint, solveSteps} from '../src/puzzle/deduce';
import {consistentHypotheses} from '../src/puzzle/verify';

// ---------------------------------------------------------------------------------------------
// Corpus builders
// ---------------------------------------------------------------------------------------------

type Tier = 1 | 2 | 3 | 4 | 5;

/** A random puzzle for a tier: random scenes in a test language (no uniqueness filtering). */
function randomPuzzle(seed: number, tier: Tier): Puzzle {
  const rng = new Rng(seed);
  const T = TIERS[tier];
  const lang = testLanguage(seed, {order: T.orders === 'any' ? undefined : 'SVO', obj: T.obj ? undefined : false});
  const nouns = rng.shuffle([...NOUNS]).slice(0, tier <= 2 ? 6 : 7);
  const animate = nouns.filter((n) => ANIMATE.includes(n));
  const verbs = rng.shuffle([...VERBS]).slice(0, 4);
  const np = (noun: Noun): NP => ({noun, plural: T.plural && rng.chance(0.3), adj: T.adj && rng.chance(0.3) ? rng.pick(ADJECTIVES) : undefined});
  const meaning = (): Meaning => {
    const verb = rng.pick(verbs);
    const subj = np(animate.length ? rng.pick(animate) : 'cat');
    const past = T.past && rng.chance(0.4);
    if (INTRANSITIVE.includes(verb)) return {subj, verb, past};
    let o = rng.pick(nouns);
    while (o === subj.noun) o = rng.pick(nouns);
    return {subj, verb, obj: np(o), past};
  };
  const n = rng.int(T.sentences[0], T.sentences[1]);
  const corpus = Array.from({length: n}, () => {
    const m = meaning();
    return {meaning: m, words: realize(lang, m)};
  });
  return puzzleOf(lang, corpus.map((s) => s.meaning), corpus[0].meaning, seed, tier);
}

function puzzleOf(lang: Puzzle['lang'], meanings: Meaning[], target: Meaning, seed = 1, tier: Tier = 5): Puzzle {
  const corpus = meanings.map((meaning) => ({meaning, words: realize(lang, meaning)}));
  const glossary = [...new Set(corpus.flatMap((s) => s.words.flatMap((w) => w.glyphs)))];
  return {
    id: `test-${seed}`,
    seed,
    tier,
    lang,
    corpus,
    tasks: [{kind: 'write', meaning: target}],
    glossary,
    candidates: glossary.map((g) => lang.morphemeOf[g]),
    difficulty: {score: 0, label: 'Gentle', techniques: [], steps: 0},
  };
}

const M = (subj: Noun, verb: Verb, obj?: Noun, o: {sp?: boolean; op?: boolean; sa?: 'big' | 'small'; oa?: 'big' | 'small'; past?: boolean} = {}): Meaning => ({
  subj: {noun: subj, plural: !!o.sp, adj: o.sa},
  verb,
  obj: obj ? {noun: obj, plural: !!o.op, adj: o.oa} : undefined,
  past: !!o.past,
});

/** Is a fact true of the hidden solution? */
const isTrue = (p: Puzzle, f: Fact) => {
  const g = p.lang.grammar;
  if (f.kind === 'glyph') return p.lang.morphemeOf[f.glyph] === f.morpheme;
  if (f.kind === 'order') return g.order === f.order;
  if (f.kind === 'adjAfter') return g.adjAfter === f.value;
  return (f.affix === 'obj' ? g.obj : g[f.affix]) === f.pos;
};

/** Exact check (independent of the reasoner): is every glossary glyph, and the order if a task needs it, determined? */
const determined = (p: Puzzle) => {
  const hs = consistentHypotheses(p.lang, p.corpus);
  const glyphs = p.glossary.every((g) => new Set(hs.map((h) => h.mapping[g])).size === 1);
  const needsOrder = p.tasks.some((t) => t.kind === 'write' && t.meaning.obj);
  return glyphs && (!needsOrder || new Set(hs.map((h) => h.grammar.order)).size === 1);
};

const tokens = (text: string, kind: 'g' | 's' | 'm') => [...text.matchAll(new RegExp(`\\[\\[${kind}:([^\\]]+)\\]\\]`, 'g'))].map((m) => m[1]);

/** Every inline token refers to something real, and the evidence is exactly the sentences cited. */
const checkStep = (p: Puzzle, s: Step) => {
  for (const g of tokens(s.text, 'g')) expect(p.glossary).toContain(g);
  for (const k of tokens(s.text, 'm')) expect(/^(n|v|a):[a-z]+$|^(plural|past|obj)$/.test(k)).toBe(true);
  const cited = [...new Set(tokens(s.text, 's').map(Number))].sort((a, b) => a - b);
  for (const i of cited) expect(i).toBeLessThan(p.corpus.length);
  expect(cited).toEqual([...s.evidence].sort((a, b) => a - b));
  expect(s.text).not.toMatch(/co-?occur|bijection|vector|hypothes|undefined|NaN|\?\?/i);
  expect(s.text.length).toBeGreaterThan(20);
};

// ---------------------------------------------------------------------------------------------

describe('layout', () => {
  it('matches realizeMorphemes for every grammar and scene shape', () => {
    const orders: Order[] = ['SVO', 'SOV', 'VSO', 'VOS', 'OVS', 'OSV'];
    const side = fc.constantFrom('prefix' as const, 'suffix' as const);
    const np = fc.record({noun: fc.constantFrom(...NOUNS), plural: fc.boolean(), adj: fc.option(fc.constantFrom(...ADJECTIVES), {nil: undefined})});
    fc.assert(
      fc.property(
        fc.record({order: fc.constantFrom(...orders), adjAfter: fc.boolean(), plural: side, past: side, obj: fc.option(side, {nil: null})}),
        np,
        fc.option(np, {nil: undefined}),
        fc.constantFrom(...VERBS),
        fc.boolean(),
        (g: Grammar, subj, obj, verb, past) => {
          const m: Meaning = {subj, verb, obj, past};
          expect(layout(g, m).map((w) => w.map((x) => x.k))).toEqual(realizeMorphemes(g, m));
        },
      ),
    );
  });
});

describe('solveSteps on the sample puzzle', () => {
  const p = samplePuzzle();
  const r = solveSteps(p);
  it('completes with only true facts, explained with valid tokens', () => {
    expect(r.complete).toBe(true);
    for (const s of r.steps) {
      expect(isTrue(p, s.fact)).toBe(true);
      checkStep(p, s);
    }
    // Everything the tasks need is established.
    const key = (f: Fact) => JSON.stringify(f);
    const have = new Set(r.facts.map(key));
    for (const f of neededFacts(p)) expect(have.has(key(f))).toBe(true);
  });
  it('starts with the simplest step and reads like a person', () => {
    expect(['lone', 'cooccur']).toContain(r.steps[0].technique);
    expect(r.steps.some((s) => s.fact.kind === 'order')).toBe(true);
    expect(r.steps.some((s) => s.fact.kind === 'adjAfter')).toBe(true);
  });
  it('takes known facts as given, in either form', () => {
    const half = Object.fromEntries(p.glossary.slice(0, 5).map((g) => [g, p.lang.morphemeOf[g]]));
    const a = solveSteps(p, half);
    const b = solveSteps(p, Object.entries(half).map(([glyph, morpheme]): Fact => ({kind: 'glyph', glyph, morpheme})));
    expect(a.steps).toEqual(b.steps);
    expect(a.complete).toBe(true);
    expect(a.steps.some((s) => s.fact.kind === 'glyph' && s.fact.glyph in half)).toBe(false);
  });
});

describe('soundness and completeness over random corpora', () => {
  it('never concludes anything false, and every step is well formed', () => {
    fc.assert(
      fc.property(fc.integer({min: 1, max: 2 ** 31 - 1}), fc.constantFrom<Tier>(1, 2, 3, 4, 5), (seed, tier) => {
        const p = randomPuzzle(seed, tier);
        const r = solveSteps(p);
        for (const s of r.steps) {
          if (!isTrue(p, s.fact)) throw new Error(`seed ${seed} tier ${tier}: false step ${JSON.stringify(s.fact)}: ${s.text}`);
          checkStep(p, s);
        }
        for (const f of r.facts) expect(isTrue(p, f)).toBe(true);
      }),
      {numRuns: 400},
    );
  });

  it('is complete exactly on the corpora that determine the answer', () => {
    let determinedCount = 0;
    for (const tier of [1, 2, 3, 4, 5] as Tier[])
      for (let seed = 1; seed <= 120; seed++) {
        const p = randomPuzzle(seed * 7919 + tier, tier);
        const r = solveSteps(p);
        const exact = determined(p);
        if (exact) determinedCount++;
        // complete implies the exact solver agrees nothing is left open...
        if (r.complete) expect(exact, `seed ${seed} tier ${tier}`).toBe(true);
        // ...and on these corpora, the human-style techniques always get there.
        if (exact) expect(r.complete, `seed ${seed} tier ${tier}`).toBe(true);
      }
    expect(determinedCount).toBeGreaterThan(300);
  });

  it('stops short, without false conclusions, on under-determined corpora', () => {
    const lang = testLanguage(11, {order: 'SOV', obj: false});
    // One sentence: the two nouns could be either way round, so the order is unknowable.
    const one = puzzleOf(lang, [M('cat', 'see', 'bird')], M('cat', 'see', 'bird'));
    const r1 = solveSteps(one);
    expect(r1.complete).toBe(false);
    for (const s of r1.steps) expect(isTrue(one, s.fact)).toBe(true);
    // Cat and dog always appear together, in mirror-image roles: nothing tells them apart.
    const pair = puzzleOf(lang, [M('cat', 'chase', 'dog'), M('dog', 'chase', 'cat'), M('bird', 'sleep')], M('bird', 'sleep'));
    const r2 = solveSteps(pair);
    expect(r2.complete).toBe(false);
    const cat = lang.glyphOf['n:cat'];
    expect(r2.facts.some((f) => f.kind === 'glyph' && f.glyph === cat)).toBe(false);
    for (const s of r2.steps) expect(isTrue(pair, s.fact)).toBe(true);
  });
});

describe('techniques', () => {
  const lang = testLanguage(5, {order: 'VSO', obj: false});
  lang.grammar.plural = 'suffix';
  it('finds a lone glyph and explains plural by the feature', () => {
    const p = puzzleOf(
      lang,
      [M('cat', 'sleep'), M('cat', 'sleep', undefined, {sp: true}), M('dog', 'see', 'fish', {op: true}), M('dog', 'eat', 'fish')],
      M('cat', 'eat', 'fish', {sp: true}),
    );
    const r = solveSteps(p);
    expect(r.complete).toBe(true);
    const plural = r.steps.find((s) => s.fact.kind === 'glyph' && s.fact.morpheme === 'plural')!;
    expect(plural).toBeDefined();
    expect(['lone', 'affix', 'cooccur']).toContain(plural.technique);
    const order = r.steps.find((s) => s.fact.kind === 'order')!;
    expect(order.fact).toEqual({kind: 'order', order: 'VSO'});
    expect(order.text).toMatch(/verb first, then subject, then object/);
  });

  it('places look-alike glyphs by word order', () => {
    // Bird and fish always appear together, but in opposite roles: only the order separates them.
    const p = puzzleOf(lang, [M('bird', 'see', 'fish'), M('fish', 'see', 'bird'), M('bird', 'sleep'), M('cat', 'eat', 'apple')], M('cat', 'see', 'bird'));
    const r = solveSteps(p);
    expect(r.complete).toBe(true);
    for (const s of r.steps) expect(isTrue(p, s.fact)).toBe(true);
    expect(r.steps.some((s) => s.technique === 'order' && s.fact.kind === 'glyph')).toBe(true);
  });
});

describe('nextHint', () => {
  const p = samplePuzzle();
  it('gives the easiest next glyph step, never one already confirmed', () => {
    const confirmed: Record<string, MorphemeKey> = {};
    for (let i = 0; i < p.glossary.length; i++) {
      const h = nextHint(p, confirmed);
      expect(h).not.toBeNull();
      expect(h!.fact.kind).toBe('glyph');
      if (h!.fact.kind !== 'glyph') return;
      expect(confirmed[h!.fact.glyph]).toBeUndefined();
      expect(isTrue(p, h!.fact)).toBe(true);
      checkStep(p, h!);
      confirmed[h!.fact.glyph] = h!.fact.morpheme;
    }
    expect(Object.keys(confirmed).length).toBe(p.glossary.length);
    // With every glyph known, the remaining hints are about grammar, then nothing.
    const last = nextHint(p, confirmed);
    if (last) expect(last.fact.kind).not.toBe('glyph');
  });
});

describe('explainWrongGuess', () => {
  it('cites only sentences that support the claim', () => {
    for (const tier of [2, 3, 4, 5] as Tier[])
      for (let seed = 1; seed <= 25; seed++) {
        const p = randomPuzzle(seed * 104729 + tier, tier);
        const scene = (i: number) => {
          const m = p.corpus[i].meaning;
          const ks = new Set<MorphemeKey>([`n:${m.subj.noun}`, `v:${m.verb}`]);
          if (m.obj) ks.add(`n:${m.obj.noun}`);
          for (const np of [m.subj, m.obj]) if (np?.adj) ks.add(`a:${np.adj}`);
          if (m.subj.plural || m.obj?.plural) ks.add('plural');
          if (m.past) ks.add('past');
          return ks;
        };
        const has = (i: number, g: string) => p.corpus[i].words.some((w) => w.glyphs.includes(g));
        const wrong: MorphemeKey[] = [...new Set(p.glossary.map((g) => p.lang.morphemeOf[g])), 'n:frog', 'past', 'obj'];
        for (const g of p.glossary)
          for (const k of wrong) {
            if (p.lang.morphemeOf[g] === k) continue;
            const t = explainWrongGuess(p, g, k);
            expect(t.length).toBeGreaterThan(20);
            for (const i of tokens(t, 's').map(Number)) expect(i).toBeLessThan(p.corpus.length);
            let m = /^\[\[s:(\d+)\]\] contains \[\[g:([^\]]+)\]\], but its scene has/.exec(t);
            if (m) {
              expect(has(+m[1], g)).toBe(true);
              if (k !== 'obj') expect(scene(+m[1]).has(k)).toBe(false);
              continue;
            }
            m = /^\[\[s:(\d+)\]\] shows .*, but \[\[g:[^\]]+\]\] isn't in it\.$/.exec(t);
            if (m) {
              expect(has(+m[1], g)).toBe(false);
              if (k !== 'obj') expect(scene(+m[1]).has(k)).toBe(true);
              continue;
            }
            if (t.startsWith('None of the scenes')) {
              for (let i = 0; i < p.corpus.length; i++) expect(scene(i).has(k)).toBe(false);
            }
          }
      }
  });
  it('explains with the sample puzzle', () => {
    const p = samplePuzzle();
    const g = p.lang.glyphOf['n:cat'];
    expect(explainWrongGuess(p, g, 'n:dog')).toMatch(/\[\[s:\d\]\] contains \[\[g:\w+\]\], but its scene has no \[\[m:n:dog\]\]\./);
  });
});

describe('performance', () => {
  it('solves tier-5 puzzles with 8 sentences well under 50 ms', () => {
    const ps: Puzzle[] = [];
    for (let seed = 1; ps.length < 30; seed++) {
      const p = randomPuzzle(seed * 31 + 5, 5);
      if (p.corpus.length === 8) ps.push(p);
    }
    solveSteps(ps[0]); // warm up
    const times = ps.map((p) => {
      const t0 = performance.now();
      solveSteps(p);
      return performance.now() - t0;
    });
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length * 0.9)]).toBeLessThan(50);
  });
});

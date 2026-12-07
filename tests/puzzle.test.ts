import fc from 'fast-check';
import {describe, expect, it} from 'vitest';
import {testLanguage} from '../src/core/fixture';
import {morphemesOf, realize, sameMeaning} from '../src/core/realize';
import type {Meaning, Puzzle, Word} from '../src/core/types';
import {TIERS} from '../src/core/types';
import {createEngine, localDateKey, WEEKDAY_TIER} from '../src/puzzle';
import {generatorStats, makePuzzle, puzzleFromScenes, tooClose, languageFor, type Tier} from '../src/puzzle/generate';
import {solveSteps} from '../src/puzzle/reasoner';
import {sensible} from '../src/puzzle/semantics';
import {LESSONS} from '../src/puzzle/tutorials';
import {verifyPuzzle} from '../src/puzzle/verify';

const engine = createEngine(testLanguage);
const TIER_LIST: Tier[] = [1, 2, 3, 4, 5];
const SWEEP = Number(process.env.GLOSSA_SWEEP ?? 500);
const BUDGET_MS = 150;

const writeTask = (p: Puzzle) => p.tasks.find((t) => t.kind === 'write') as {kind: 'write'; meaning: Meaning};
const writeIx = (p: Puzzle) => p.tasks.findIndex((t) => t.kind === 'write');

describe('generator: seed sweep', () => {
  const summary: Record<string, string | number>[] = [];

  for (const tier of TIER_LIST) {
    it(`tier ${tier}: ${SWEEP} puzzles are sound, fair, fast, well-formed`, () => {
      const times: number[] = [];
      let score = 0, reads = 0, steps = 0, glyphs = 0;
      const labels: Record<string, number> = {};
      const sizes: Record<number, number> = {};
      const before = {...generatorStats, failures: {...generatorStats.failures}};
      for (let seed = 1; seed <= SWEEP; seed++) {
        const t0 = performance.now();
        const p = makePuzzle({id: `s${seed}`, seed, tier, makeLanguage: testLanguage});
        times.push(performance.now() - t0);
        const where = `tier ${tier} seed ${seed}`;

        const v = verifyPuzzle(p);
        expect(v.problems, where).toEqual([]);
        expect(solveSteps(p).complete, where).toBe(true);

        const [lo, hi] = TIERS[tier].sentences;
        expect(p.corpus.length, where).toBeGreaterThanOrEqual(lo);
        expect(p.corpus.length, where).toBeLessThanOrEqual(hi);
        const task = writeTask(p).meaning;
        for (const s of p.corpus) {
          expect(sameMeaning(s.meaning, task), `${where}: task verbatim in corpus`).toBe(false);
          expect(tooClose(s.meaning, task), `${where}: corpus gives the task away`).toBe(false);
          expect(sensible(s.meaning), where).toBe(true);
          expect(s.words).toEqual(realize(p.lang, s.meaning));
        }
        expect(new Set(p.corpus.map((s) => JSON.stringify(s.meaning))).size, `${where}: duplicate scenes`).toBe(p.corpus.length);
        // Glossary: corpus glyphs in first-appearance order. Candidates: exactly the scenes' morphemes.
        expect(p.glossary).toEqual([...new Set(p.corpus.flatMap((s) => s.words.flatMap((w) => w.glyphs)))]);
        expect([...p.candidates].sort()).toEqual([...new Set(p.corpus.flatMap((s) => morphemesOf(s.meaning, p.lang.grammar)))].sort());

        // Tier features.
        const g = p.lang.grammar;
        if (tier === 1) expect(g.order).toBe('SVO');
        expect(!!g.obj).toBe(tier === 5);
        if (tier === 3) expect(task.subj.plural || task.obj?.plural).toBe(true);
        if (tier === 4) expect(!!(task.subj.adj || task.obj?.adj)).toBe(true);
        if (tier === 5) expect(task.past).toBe(true);
        if (tier < 5) expect(p.corpus.some((s) => s.meaning.past)).toBe(false);
        if (tier < 4) expect(p.corpus.some((s) => s.meaning.subj.adj || s.meaning.obj?.adj)).toBe(false);
        if (tier < 3) expect(p.corpus.some((s) => s.meaning.subj.plural || s.meaning.obj?.plural)).toBe(false);

        score += p.difficulty.score;
        steps += p.difficulty.steps;
        glyphs += p.glossary.length;
        labels[p.difficulty.label] = (labels[p.difficulty.label] ?? 0) + 1;
        sizes[p.corpus.length] = (sizes[p.corpus.length] ?? 0) + 1;
        if (p.tasks.some((t) => t.kind === 'read')) reads++;
      }
      times.sort((a, b) => a - b);
      const pct = (q: number) => times[Math.min(times.length - 1, Math.floor(q * times.length))];
      expect(pct(0.99), `tier ${tier} p99 generation time`).toBeLessThan(BUDGET_MS);
      const attempts = generatorStats.attempts - before.attempts;
      summary.push({
        tier,
        'mean ms': +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1),
        'p99 ms': +pct(0.99).toFixed(1),
        'max ms': +times[times.length - 1].toFixed(1),
        'attempts/puzzle': +(attempts / SWEEP).toFixed(2),
        'mean score': +(score / SWEEP).toFixed(1),
        'mean steps': +(steps / SWEEP).toFixed(1),
        'mean glyphs': +(glyphs / SWEEP).toFixed(1),
        sentences: JSON.stringify(sizes),
        labels: JSON.stringify(labels),
        'with read task': reads,
      });
    }, 300_000);
  }

  it('difficulty rises with tier on average, and tier 1 is gentle', () => {
    expect(summary.length).toBe(5);
    console.table(summary);
    const means = summary.map((r) => r['mean score'] as number);
    for (let i = 1; i < means.length; i++) expect(means[i], `tier ${i + 1} vs ${i}`).toBeGreaterThan(means[i - 1]);
    const t1 = JSON.parse(summary[0].labels as string) as Record<string, number>;
    expect((t1.Gentle ?? 0) / SWEEP).toBeGreaterThan(0.75);
    expect(t1.Tricky ?? 0).toBe(0);
    expect(t1.Fiendish ?? 0).toBe(0);
  });
});

describe('generator: determinism and variety', () => {
  it('the same seed gives the same puzzle; different seeds give different puzzles', () => {
    for (const tier of TIER_LIST) {
      const a = makePuzzle({id: 'x', seed: 99, tier, makeLanguage: testLanguage});
      const b = makePuzzle({id: 'x', seed: 99, tier, makeLanguage: testLanguage});
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      const distinct = new Set(Array.from({length: 60}, (_, i) => JSON.stringify(makePuzzle({id: 'x', seed: 1000 + i, tier, makeLanguage: testLanguage}).corpus.map((s) => s.meaning))));
      expect(distinct.size).toBeGreaterThanOrEqual(58);
    }
  });
});

describe('engine', () => {
  it('daily: same local date, same puzzle; tier follows the weekday', () => {
    const mon = new Date(2026, 11, 7, 9, 0), monLate = new Date(2026, 11, 7, 23, 59);
    expect(localDateKey(mon)).toBe('2026-12-07');
    expect(JSON.stringify(engine.daily(mon))).toBe(JSON.stringify(engine.daily(monLate)));
    expect(engine.daily(mon).id).toBe('daily-2026-12-07');
    for (let d = 7; d < 14; d++) {
      const date = new Date(2026, 11, d);
      expect(engine.daily(date).tier).toBe(WEEKDAY_TIER[date.getDay()]);
    }
    expect(engine.daily(mon).tier).toBe(2);
    expect(engine.daily(new Date(2026, 11, 12)).tier).toBe(5); // Saturday
  });

  it('practice puzzles are keyed by tier and seed', () => {
    const p = engine.practice(3, 4242);
    expect(p.id).toBe('practice-3-4242');
    expect(p.tier).toBe(3);
  });

  it('tutorials: tiers 1-3, one new idea each, sound with any language seed', () => {
    const sizes = [3, 4, 4];
    for (const n of [1, 2, 3] as const) {
      const p = engine.tutorial(n);
      expect(p.tier).toBe(n);
      expect(p.corpus.length).toBe(sizes[n - 1]);
      expect(verifyPuzzle(p).ok).toBe(true);
      expect(solveSteps(p).complete).toBe(true);
      // Gentle techniques only: no elimination chains in a lesson.
      expect(p.difficulty.techniques.every((t) => ['lone', 'cooccur', 'order', 'affix', 'affixpos'].includes(t))).toBe(true);
      expect(p.difficulty.label === 'Gentle' || p.difficulty.label === 'Steady').toBe(true);
      // The lesson's scenes don't depend on the language: they work for many languages.
      const l = LESSONS[n];
      for (let seed = 1; seed <= 60; seed++) {
        const lang = languageFor(seed, l.tier, testLanguage, l.order);
        expect(puzzleFromScenes('t', seed, l.tier, lang, l.scenes, [{kind: 'write', meaning: l.task}]), `lesson ${n} lang ${seed}`).not.toBeNull();
      }
    }
    expect(engine.tutorial(1).difficulty.label).toBe('Gentle');
  });

  it('solveSteps and nextHint come from the reasoner', () => {
    const p = engine.practice(4, 7);
    const steps = engine.solveSteps(p);
    expect(steps.length).toBe(p.difficulty.steps);
    expect(engine.nextHint(p, {})).toEqual(steps[0]);
    const all = Object.fromEntries(p.glossary.map((g) => [g, p.lang.morphemeOf[g]]));
    const last = engine.nextHint(p, all);
    expect(last === null || last.fact.kind !== 'glyph').toBe(true);
  });

  it('checkGuess accepts the truth and explains a wrong guess', () => {
    const p = engine.practice(2, 11);
    const g = p.glossary[0];
    expect(engine.checkGuess(p, g, p.lang.morphemeOf[g])).toEqual({ok: true});
    const wrong = p.candidates.find((k) => k !== p.lang.morphemeOf[g])!;
    const v = engine.checkGuess(p, g, wrong);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/\[\[g:/);
  });
});

describe('engine.checkTask: write', () => {
  const answerOf = (p: Puzzle): Word[] => realize(p.lang, writeTask(p).meaning);
  const reasonOf = (p: Puzzle, ws: Word[]) => {
    const v = engine.checkTask(p, writeIx(p), ws);
    expect(v.ok).toBe(false);
    return v.ok ? '' : v.reason;
  };

  it('accepts the right answer', () => {
    for (const tier of TIER_LIST) for (let s = 1; s <= 20; s++) {
      const p = engine.practice(tier, s);
      expect(engine.checkTask(p, writeIx(p), answerOf(p))).toEqual({ok: true});
    }
  });

  it('wrong word order: says so and cites a sentence showing the order', () => {
    const p = engine.practice(2, 5);
    const r = reasonOf(p, [...answerOf(p)].reverse());
    expect(r).toMatch(/order/);
    expect(r).toMatch(/\[\[s:\d+\]\]/);
  });

  it('missing plural mark: names the plural and cites an example', () => {
    for (let s = 1; s <= 40; s++) {
      const p = engine.practice(3, s);
      const plural = p.lang.glyphOf.plural;
      const stripped = answerOf(p).map((w) => ({glyphs: w.glyphs.filter((g) => g !== plural)}));
      const r = reasonOf(p, stripped);
      expect(r).toMatch(/more than one/);
      expect(r).toMatch(/\[\[s:\d+\]\]/);
    }
  });

  it('a mark on the wrong side of its word: names the side', () => {
    const p = engine.practice(3, 2);
    const flipped = answerOf(p).map((w) => ({glyphs: [...w.glyphs].reverse()}));
    expect(reasonOf(p, flipped)).toMatch(/goes (before|after)/);
  });

  it('a glyph for something not in the scene: names that word and why', () => {
    const p = engine.practice(2, 9);
    const ans = answerOf(p);
    const inScene = new Set(ans.flatMap((w) => w.glyphs));
    const stranger = p.glossary.find((g) => !inScene.has(g))!;
    const swapped = ans.map((w, i) => (i === 0 ? {glyphs: [stranger]} : w));
    const r = reasonOf(p, swapped);
    expect(r).toContain(`[[g:${stranger}]]`);
    expect(r).toMatch(/This scene has no/);
  });

  it('a glyph never seen in the corpus is called out', () => {
    const p = engine.practice(1, 3);
    const unseen = Object.keys(p.lang.morphemeOf).find((g) => !p.glossary.includes(g))!;
    expect(reasonOf(p, [{glyphs: [unseen]}, ...answerOf(p).slice(1)])).toMatch(/none of the sentences/);
  });

  it('adjective on the wrong side of its noun: cites the adjective rule', () => {
    for (let s = 1; s <= 30; s++) {
      const p = engine.practice(4, s);
      const m = writeTask(p).meaning;
      const np = m.subj.adj ? m.subj : m.obj!;
      const ans = answerOf(p);
      const a = ans.findIndex((w) => w.glyphs[0] === p.lang.glyphOf[`a:${np.adj!}`]);
      const moved = [...ans];
      const n = p.lang.grammar.adjAfter ? a - 1 : a + 1;
      [moved[a], moved[n]] = [moved[n], moved[a]];
      expect(reasonOf(p, moved)).toMatch(/adjective/i);
    }
  });

  it('never accepts a wrong answer, and every reason is grounded but never the whole answer', () => {
    const p = engine.practice(5, 3);
    const ans = answerOf(p);
    const pool = [...p.glossary];
    fc.assert(
      fc.property(fc.array(fc.array(fc.constantFrom(...pool), {minLength: 1, maxLength: 3}), {minLength: 1, maxLength: 5}), (ws) => {
        const words = ws.map((glyphs) => ({glyphs}));
        const v = engine.checkTask(p, writeIx(p), words);
        const right = JSON.stringify(words) === JSON.stringify(ans);
        expect(v.ok).toBe(right);
        if (!v.ok) {
          expect(v.reason.length).toBeGreaterThan(10);
          // Reasons never write out the answer: never all of its glyphs in order.
          expect(v.reason).not.toContain(ans.flatMap((w) => w.glyphs.map((g) => `[[g:${g}]]`)).join(''));
        }
      }),
      {numRuns: 400, seed: 7},
    );
  });
});

describe('engine.checkTask: read', () => {
  it('accepts the right choice and explains a wrong one', () => {
    let tested = 0;
    for (let s = 1; s <= 60 && tested < 10; s++) {
      const p = engine.practice(4, s);
      const i = p.tasks.findIndex((t) => t.kind === 'read');
      if (i < 0) continue;
      const t = p.tasks[i] as Extract<Puzzle['tasks'][number], {kind: 'read'}>;
      expect(engine.checkTask(p, i, t.answer)).toEqual({ok: true});
      for (let c = 0; c < t.choices.length; c++) {
        if (c === t.answer) continue;
        const v = engine.checkTask(p, i, c);
        expect(v.ok).toBe(false);
        if (!v.ok) expect(v.reason).toMatch(/\[\[(s|m):/);
      }
      tested++;
    }
    expect(tested).toBeGreaterThan(3);
  });
});

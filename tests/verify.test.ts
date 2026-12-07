import fc from 'fast-check';
import {describe, expect, it} from 'vitest';
import {samplePuzzle, testLanguage} from '../src/core/fixture';
import {realize, sameWords} from '../src/core/realize';
import {Rng} from '../src/core/rng';
import {ADJECTIVES, ANIMATE, type Adjective, type Grammar, INTRANSITIVE, type Language, type Meaning, type Noun, NOUNS, type NP, type Puzzle, type Task, type Verb, VERBS} from '../src/core/types';
import {ALL_GRAMMARS, consistentHypotheses, grammarSpread, verifyPuzzle, writeUnder} from '../src/puzzle/verify';

// ---------- helpers ----------

const np = (noun: Noun, o: {pl?: boolean; adj?: Adjective} = {}): NP => ({noun, plural: !!o.pl, adj: o.adj});
const M = (subj: NP, verb: Verb, obj?: NP, past = false): Meaning => ({subj, verb, obj, past});

/** A language with a chosen grammar (the fixture's random mapping, grammar overridden). */
const langWith = (seed: number, g: Partial<Grammar> = {}): Language => {
  const lang = testLanguage(seed);
  lang.grammar = {order: 'SVO', adjAfter: false, plural: 'suffix', past: 'suffix', obj: null, ...g};
  return lang;
};

const puzzleOf = (lang: Language, meanings: Meaning[], tasks: Task[]): Puzzle => {
  const corpus = meanings.map((meaning) => ({meaning, words: realize(lang, meaning)}));
  const glossary = [...new Set(corpus.flatMap((s) => s.words.flatMap((w) => w.glyphs)))];
  return {
    id: 'test',
    seed: lang.seed,
    tier: 5,
    lang,
    corpus,
    tasks,
    glossary,
    candidates: glossary.map((g) => lang.morphemeOf[g]),
    difficulty: {score: 0, label: 'Gentle', techniques: [], steps: 0},
  };
};

const write = (meaning: Meaning): Task => ({kind: 'write', meaning});
const read = (lang: Language, choices: Meaning[], answer: number): Task => ({kind: 'read', words: realize(lang, choices[answer]), choices, answer});

type Features = {plural: boolean; adj: boolean; past: boolean};
const ALL_FEATURES: Features = {plural: true, adj: true, past: true};
const randomNP = (rng: Rng, pool: readonly Noun[], f: Features): NP => ({
  noun: rng.pick(pool),
  plural: f.plural && rng.chance(0.35),
  adj: f.adj && rng.chance(0.3) ? rng.pick(ADJECTIVES) : undefined,
});
const randomMeaning = (rng: Rng, f: Features = ALL_FEATURES): Meaning => {
  const verb = rng.pick(VERBS);
  return {subj: randomNP(rng, ANIMATE, f), verb, obj: INTRANSITIVE.includes(verb) ? undefined : randomNP(rng, NOUNS, f), past: f.past && rng.chance(0.35)};
};

/** A tier-5-sized random puzzle: 8 sentences, a write task and a 4-way read task. */
const randomPuzzle = (seed: number): Puzzle => {
  const rng = new Rng(seed);
  const lang = testLanguage(seed);
  const meanings = Array.from({length: 8}, () => randomMeaning(rng));
  const choices = Array.from({length: 4}, () => randomMeaning(rng));
  return puzzleOf(lang, meanings, [write(randomMeaning(rng)), read(lang, choices, 0)]);
};

const sameGrammar = (a: Grammar, b: Grammar) => JSON.stringify(a) === JSON.stringify(b);

// ---------- the hypothesis space ----------

describe('consistentHypotheses', () => {
  it('enumerates 144 distinct grammars', () => {
    expect(ALL_GRAMMARS).toHaveLength(144);
    expect(new Set(ALL_GRAMMARS.map((g) => JSON.stringify(g))).size).toBe(144);
  });

  it('never reads the solution: works on a language stripped of grammar and mapping', () => {
    const lang = testLanguage(3);
    const meanings = [M(np('cat'), 'see', np('dog')), M(np('dog'), 'sleep')];
    const corpus = meanings.map((meaning) => ({meaning, words: realize(lang, meaning)}));
    const stripped = {script: lang.script} as Language; // grammar/glyphOf/morphemeOf undefined: any read would throw
    expect(consistentHypotheses(stripped, corpus).length).toBeGreaterThan(0);
  });

  it('property: the true grammar and mapping are always among the hypotheses', () => {
    fc.assert(
      fc.property(fc.integer({min: 1, max: 2 ** 31 - 1}), fc.integer({min: 1, max: 8}), (seed, n) => {
        const rng = new Rng(seed ^ 0x5bd1e995);
        const lang = testLanguage(seed);
        const corpus = Array.from({length: n}, () => {
          const meaning = randomMeaning(rng);
          return {meaning, words: realize(lang, meaning)};
        });
        const glyphs = new Set(corpus.flatMap((s) => s.words.flatMap((w) => w.glyphs)));
        const hs = consistentHypotheses(lang, corpus);
        const truth = hs.find((h) => sameGrammar(h.grammar, lang.grammar));
        expect(truth).toBeDefined();
        expect(Object.keys(truth!.mapping).sort()).toEqual([...glyphs].sort());
        for (const g of glyphs) expect(truth!.mapping[g]).toBe(lang.morphemeOf[g]);
      }),
      {numRuns: 300},
    );
  });

  it('property: every hypothesis really writes the corpus, and none consistent is missed', () => {
    fc.assert(
      fc.property(fc.integer({min: 1, max: 2 ** 31 - 1}), fc.integer({min: 1, max: 6}), (seed, n) => {
        const rng = new Rng(seed);
        const lang = testLanguage(seed);
        const corpus = Array.from({length: n}, () => {
          const meaning = randomMeaning(rng);
          return {meaning, words: realize(lang, meaning)};
        });
        const hs = consistentHypotheses(lang, corpus);
        // Soundness of each hypothesis: it re-writes every sentence exactly.
        for (const h of hs) {
          for (const s of corpus) {
            const r = writeUnder(h, s.meaning);
            expect('words' in r && sameWords(r.words, s.words)).toBe(true);
          }
        }
        // Completeness, checked by brute force: any grammar that writes the corpus identically with
        // the true glyphs must be listed (with the true mapping).
        for (const g of ALL_GRAMMARS) {
          const alt = {...lang, grammar: g};
          if (corpus.every((s) => sameWords(realize(alt, s.meaning), s.words))) {
            expect(hs.some((h) => sameGrammar(h.grammar, g) && Object.entries(h.mapping).every(([gl, k]) => lang.morphemeOf[gl] === k))).toBe(true);
          }
        }
      }),
      {numRuns: 200},
    );
  });
});

// ---------- verdicts on crafted puzzles ----------

describe('verifyPuzzle accepts determined puzzles', () => {
  it('a rich SOV corpus with a write and a read task', () => {
    const lang = langWith(11, {order: 'SOV', obj: 'suffix', plural: 'prefix', past: 'suffix', adjAfter: true});
    const p = puzzleOf(
      lang,
      [
        M(np('cat'), 'see', np('bird')),
        M(np('bird', {pl: true}), 'eat', np('fish'), true),
        M(np('dog', {adj: 'big'}), 'chase', np('cat', {pl: true})),
        M(np('fish'), 'sleep', undefined, true),
        M(np('cat', {adj: 'small'}), 'see', np('dog')),
        M(np('dog'), 'eat', np('bird')),
      ],
      [
        write(M(np('fish', {adj: 'big'}), 'chase', np('dog', {pl: true}), true)),
        read(lang, [M(np('cat'), 'eat', np('dog')), M(np('dog'), 'eat', np('cat')), M(np('cat'), 'eat', np('dog'), true)], 1),
      ],
    );
    const v = verifyPuzzle(p);
    expect(v.problems).toEqual([]);
    expect(v.ok).toBe(true);
    expect(v.hypotheses).toBe(1);
  });

  it('tolerates ambiguity the tasks never touch (intransitive corpus, intransitive task)', () => {
    const lang = langWith(5);
    const p = puzzleOf(lang, [M(np('cat'), 'sleep'), M(np('dog'), 'sleep'), M(np('cat'), 'sing')], [write(M(np('dog'), 'sing'))]);
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(true);
    // S-before-V orders (SVO, SOV, OSV) × adjective side × plural side × past side × 3 object markers.
    expect(v.hypotheses).toBe(3 * 2 * 2 * 2 * 3);
  });

  it('a read task may use an unseen glyph that elimination pins down', () => {
    const lang = langWith(8);
    const p = puzzleOf(lang, [M(np('cat'), 'sleep'), M(np('dog'), 'sleep'), M(np('cat'), 'sing')], [
      read(lang, [M(np('cat'), 'sing'), M(np('bird'), 'sing')], 1), // bird's glyph is new: only choice 1 can fit
    ]);
    expect(verifyPuzzle(p).problems).toEqual([]);
  });
});

describe('verifyPuzzle rejects ambiguous puzzles', () => {
  it('an intransitive-only corpus cannot fix the order for a transitive task', () => {
    const lang = langWith(5, {order: 'SVO'});
    const p = puzzleOf(lang, [M(np('cat'), 'sleep'), M(np('dog'), 'sleep'), M(np('cat'), 'sing')], [write(M(np('cat'), 'see', np('dog')))]);
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(false);
    expect(grammarSpread(consistentHypotheses(lang, p.corpus))).toContain('order SVO|SOV|OSV');
    expect(v.problems.join('\n')).toMatch(/no glyph is known for v:see/);
  });

  it('one transitive sentence cannot tell SVO from SOV (or any order)', () => {
    const lang = langWith(6, {order: 'SVO'});
    const p = puzzleOf(lang, [M(np('cat'), 'see', np('dog'))], [write(M(np('dog'), 'see', np('cat')))]);
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(/Task 0: readings write it 3 different ways \(order SVO\|SOV\|VSO\|VOS\|OVS\|OSV/);
  });

  it('mirror-image sentences cannot tell subject from object (SVO vs OVS)', () => {
    const lang = langWith(9, {order: 'SVO'});
    const p = puzzleOf(lang, [M(np('cat'), 'see', np('dog')), M(np('dog'), 'see', np('cat'))], [write(M(np('cat'), 'see', np('cat')))]);
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(false);
    const orders = new Set(consistentHypotheses(lang, p.corpus).map((h) => h.grammar.order));
    expect([...orders].sort()).toEqual(['OVS', 'SVO']);
    expect(v.problems.join('\n')).toMatch(new RegExp(`Glyph ${lang.glyphOf['n:cat']} is undetermined: it could be (n:cat or n:dog|n:dog or n:cat)`));
  });

  it('two glyphs that always co-occur in a word cannot be told apart (cat only ever plural)', () => {
    const lang = langWith(12, {plural: 'suffix'});
    const p = puzzleOf(lang, [M(np('cat', {pl: true}), 'sleep'), M(np('dog'), 'see', np('cat', {pl: true})), M(np('dog'), 'eat', np('fish'))], [write(M(np('cat', {pl: true}), 'sing'))]);
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(new RegExp(`Glyph ${lang.glyphOf['n:cat']} is undetermined: it could be (n:cat or plural|plural or n:cat)`));
  });

  it('two words that always co-occur cannot be told apart (cat only ever big)', () => {
    const lang = langWith(13, {adjAfter: false});
    const big = {adj: 'big' as const};
    const p = puzzleOf(lang, [M(np('cat', big), 'sleep'), M(np('dog'), 'see', np('cat', big)), M(np('dog'), 'eat', np('fish'))], [write(M(np('dog'), 'sleep'))]);
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(new RegExp(`Glyph ${lang.glyphOf['a:big']} is undetermined: it could be (a:big or n:cat|n:cat or a:big)`));
  });

  it('a plural task is undetermined when no plural appears', () => {
    const lang = langWith(14);
    const p = puzzleOf(lang, [M(np('cat'), 'see', np('dog')), M(np('dog'), 'eat', np('fish')), M(np('cat'), 'sleep')], [write(M(np('cat', {pl: true}), 'sleep'))]);
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(false);
    expect(grammarSpread(consistentHypotheses(lang, p.corpus))).toContain('plural prefix|suffix');
    expect(v.problems.join('\n')).toMatch(/no glyph is known for plural/);
  });

  it('a read task whose choices look the same is rejected', () => {
    const lang = langWith(15);
    const base = [M(np('cat'), 'sleep'), M(np('dog'), 'sleep'), M(np('cat'), 'sing')];
    // 'bird' and 'horse' are both unseen: either could be the new glyph.
    const p = puzzleOf(lang, base, [read(lang, [M(np('bird'), 'sing'), M(np('horse'), 'sing')], 0)]);
    expect(verifyPuzzle(p).problems.join('\n')).toMatch(/Task 0: in \d+ of \d+ readings the inscription fits choices 0, 1/);
  });

  it('catches a stored read answer that is not the proven one', () => {
    const lang = langWith(16);
    const p = puzzleOf(lang, [M(np('cat'), 'sleep'), M(np('dog'), 'sleep'), M(np('cat'), 'sing')], [read(lang, [M(np('cat'), 'sleep'), M(np('dog'), 'sing')], 0)]);
    (p.tasks[0] as Extract<Task, {kind: 'read'}>).answer = 1;
    expect(verifyPuzzle(p).problems.join('\n')).toMatch(/proven choice 0 is not the stored answer 1/);
  });

  it('catches a corpus that is not written in the puzzle language', () => {
    const lang = langWith(17);
    const p = puzzleOf(lang, [M(np('cat'), 'see', np('dog')), M(np('dog'), 'sleep')], []);
    p.corpus[1].words.reverse(); // now "sleep dog" in an SVO language
    const v = verifyPuzzle(p);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(/No grammar|not among the consistent readings/);
  });
});

// ---------- fixture and timing ----------

describe('fixture sample puzzle', () => {
  it('samplePuzzle() is sound', () => {
    const p = samplePuzzle();
    const v = verifyPuzzle(p);
    console.log(`samplePuzzle: ok=${v.ok}, ${v.hypotheses} readings (${grammarSpread(consistentHypotheses(p.lang, p.corpus))}); problems: ${v.problems.join(' | ') || 'none'}`);
    expect(v.ok).toBe(true);
  });
});

describe('performance', () => {
  it('verifies a tier-5-sized puzzle in under 10 ms', () => {
    const puzzles = Array.from({length: 300}, (_, i) => randomPuzzle(1000 + i));
    puzzles.slice(0, 20).forEach(verifyPuzzle); // warm up the JIT
    const times = puzzles.map((p) => {
      const t0 = performance.now();
      verifyPuzzle(p);
      return performance.now() - t0;
    });
    times.sort((a, b) => a - b);
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    const p95 = times[Math.floor(times.length * 0.95)];
    console.log(`verifyPuzzle on 300 tier-5-sized puzzles: mean ${mean.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms, max ${times[times.length - 1].toFixed(3)} ms`);
    expect(mean).toBeLessThan(10);
    expect(p95).toBeLessThan(10);
  });
});

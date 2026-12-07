import fc from 'fast-check';
import {describe, expect, it} from 'vitest';
import {morphemesOf, realize, realizeMorphemes} from '../src/core/realize';
import {ADJECTIVES, ANIMATE, type GlyphShape, INTRANSITIVE, type Meaning, NOUNS, type Order, VERBS} from '../src/core/types';
import {generateLanguage, syllabify} from '../src/lang';
import {buildLanguage, INK_HUES} from '../src/lang/assemble';
import {ENGLISH, REAL_LANGUAGES} from '../src/lang/blocklist';
import {generateGrammar, ORDER_WEIGHTS} from '../src/lang/grammar';
import {affixPos} from '../src/lang/lexicon';
import {resemblesRealLanguage} from '../src/lang/names';
import {distance, generatePhonology, isOffensive, plain, PROFILE_IDS, skeleton} from '../src/lang/phonology';
import {AFFIX_KEYS, ALL_KEYS, ROOT_KEYS, STAGE, streamFor} from '../src/lang/util';

/** A stand-in script so bulk property sweeps test this module's logic quickly. */
const stubScript = (_seed: number, c: {roots: number; affixes: number}) => {
  const mk = (n: number, tag: string): GlyphShape[] => Array.from({length: n}, (_, i) => ({strokes: [`M ${tag} ${i}`]}));
  return {roots: mk(c.roots, 'r'), affixes: mk(c.affixes, 'a')};
};
const lang = (seed: number, c?: {order?: Order; obj?: boolean}) => buildLanguage(seed, c, stubScript);
const SEEDS = Array.from({length: 400}, (_, i) => i * 7919 + 1);
const ORDERS = Object.keys(ORDER_WEIGHTS) as Order[];

// The real script generator is slower than this module; give these few calls room.
describe('generateLanguage (with the real script)', {timeout: 30_000}, () => {
  it('is deterministic per seed', () => {
    for (const s of [1, 99, 2026_12_07]) expect(generateLanguage(s)).toEqual(generateLanguage(s));
  });

  it('is complete: every morpheme has one glyph, a sound and a drawn shape; glyph ids are a bijection', () => {
    for (const s of [3, 41, 777]) {
      const L = generateLanguage(s, {order: 'VSO'});
      expect(Object.keys(L.glyphOf).sort()).toEqual([...ALL_KEYS].sort());
      expect(Object.keys(L.morphemeOf).sort()).toEqual(ALL_KEYS.map((_, i) => `g${i}`).sort());
      for (const k of ALL_KEYS) expect(L.morphemeOf[L.glyphOf[k]]).toBe(k);
      for (const k of ALL_KEYS) expect(L.sound[k]).toMatch(/\S/);
      for (const id of Object.keys(L.morphemeOf)) expect(L.script[id].strokes.length).toBeGreaterThan(0);
    }
  });

  it('writes sentences with realize(): every glyph written is in the script and reads back', () => {
    const L = generateLanguage(5);
    const m: Meaning = {subj: {noun: 'bird', plural: true, adj: 'big'}, verb: 'chase', obj: {noun: 'fish', plural: true, adj: 'small'}, past: true};
    const words = realize(L, m);
    const read = words.map((w) => w.glyphs.map((g) => L.morphemeOf[g]));
    expect(read).toEqual(realizeMorphemes(L.grammar, m));
    for (const w of words) for (const g of w.glyphs) expect(L.script[g]).toBeDefined();
  });
});

describe('assembly', () => {
  it('is deterministic for arbitrary seeds (property)', () => {
    fc.assert(fc.property(fc.integer({min: -(2 ** 31), max: 2 ** 32 - 1}), (s) => {
      expect(lang(s)).toEqual(lang(s));
    }), {numRuns: 100, seed: 42});
  });

  it('glyphOf/morphemeOf are inverse bijections over g0..g28, roots get root glyphs, affixes affix glyphs', () => {
    for (const s of SEEDS.slice(0, 100)) {
      const L = lang(s);
      const ids = Object.values(L.glyphOf);
      expect(new Set(ids).size).toBe(29);
      for (const k of ALL_KEYS) expect(L.morphemeOf[L.glyphOf[k]]).toBe(k);
      for (const k of ROOT_KEYS) expect(L.script[L.glyphOf[k]].strokes[0]).toMatch(/^M r /);
      for (const k of AFFIX_KEYS) expect(L.script[L.glyphOf[k]].strokes[0]).toMatch(/^M a /);
    }
  });

  it('glyph ids reveal nothing about meaning', () => {
    for (const k of ['n:bird', 'v:see', 'plural'] as const) {
      const ids = new Set(SEEDS.slice(0, 200).map((s) => lang(s).glyphOf[k]));
      expect(ids.size).toBeGreaterThan(25); // of 29 possible
    }
  });

  it('hue is an integer 0..359 near a curated ink hue, never yellow/olive or body-ink blue', () => {
    for (const s of SEEDS) {
      const {hue} = lang(s);
      expect(Number.isInteger(hue) && hue >= 0 && hue < 360).toBe(true);
      expect(INK_HUES.some((h) => Math.abs(((hue - h + 540) % 360) - 180) <= 4)).toBe(true);
      expect(hue > 40 && hue < 140).toBe(false);
      expect(hue > 215 && hue < 245).toBe(false);
    }
  });

  it('generates a language well under 30 ms (excluding the script)', () => {
    const t = performance.now();
    for (const s of SEEDS.slice(0, 200)) lang(s);
    expect((performance.now() - t) / 200).toBeLessThan(10);
  });
});

describe('grammar', () => {
  it('honours constraints', () => {
    for (const s of SEEDS.slice(0, 60))
      for (const order of ORDERS) {
        expect(lang(s, {order}).grammar.order).toBe(order);
        expect(lang(s, {order, obj: false}).grammar.obj).toBeNull();
        expect(lang(s, {order, obj: true}).grammar.obj).not.toBeNull();
      }
  });

  it('constraints never change a language’s roots: sounds are independent of grammar', () => {
    for (const s of SEEDS.slice(0, 60)) {
      const free = lang(s);
      for (const order of ORDERS) {
        const c = lang(s, {order, obj: false});
        for (const k of ROOT_KEYS) expect(c.sound[k]).toBe(free.sound[k]);
      }
    }
  });

  it('word order frequencies over 2,000 seeds match the typological weights', () => {
    const counts = Object.fromEntries(ORDERS.map((o) => [o, 0])) as Record<Order, number>;
    for (let s = 0; s < 2000; s++) counts[generateGrammar(streamFor(s, STAGE.grammar)).order]++;
    for (const o of ORDERS) {
      expect(counts[o]).toBeGreaterThan(0); // rare orders do occur
      expect(Math.abs(counts[o] / 2000 - ORDER_WEIGHTS[o] / 100)).toBeLessThan(0.025);
    }
    expect(counts.SOV + counts.SVO).toBeGreaterThan(counts.VSO * 4);
  });

  it('affixes lean to suffixes, most strongly for object case', () => {
    let suf = {plural: 0, past: 0, obj: 0};
    for (let s = 0; s < 2000; s++) {
      const g = generateGrammar(streamFor(s, STAGE.grammar));
      suf = {plural: suf.plural + +(g.plural === 'suffix'), past: suf.past + +(g.past === 'suffix'), obj: suf.obj + +(g.obj === 'suffix')};
    }
    expect(suf.plural).toBeGreaterThan(1200);
    expect(suf.obj).toBeGreaterThan(suf.plural);
    expect(suf.plural).toBeLessThan(1900); // prefixes still occur
  });
});

describe('sounds', () => {
  it('roots are 1-3 syllables, distinct and at least two sound changes apart', () => {
    for (const s of SEEDS) {
      const L = lang(s);
      const roots = ROOT_KEYS.map((k) => L.sound[k]);
      for (const r of roots) {
        expect(syllabify(r).length, `${s} ${r}`).toBeGreaterThanOrEqual(1);
        expect(syllabify(r).length, `${s} ${r}`).toBeLessThanOrEqual(3);
        expect(r).toMatch(/^[^-\s]+$/);
      }
      for (let i = 0; i < roots.length; i++)
        for (let j = i + 1; j < roots.length; j++) expect(distance(skeleton(roots[i]), skeleton(roots[j])), `seed ${s}: ${roots[i]} ~ ${roots[j]}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('affixes are short, distinct, and hyphenated on the side the grammar attaches them', () => {
    for (const s of SEEDS) {
      const L = lang(s);
      const bodies = AFFIX_KEYS.map((a) => plain(L.sound[a]));
      expect(new Set(bodies).size).toBe(3);
      for (const a of AFFIX_KEYS) {
        const pos = affixPos(L.grammar, a);
        expect(L.sound[a]).toMatch(pos === 'prefix' ? /^[^-]+-$/ : /^-[^-]+$/);
        expect(syllabify(L.sound[a]).length).toBe(1);
        expect(plain(L.sound[a]).length).toBeLessThanOrEqual(3);
      }
    }
  });

  it('no root, name or root+affix form is an English or offensive word', () => {
    for (const s of SEEDS) {
      const L = lang(s);
      for (const k of ROOT_KEYS) {
        expect(ENGLISH.has(plain(L.sound[k])), L.sound[k]).toBe(false);
        expect(isOffensive(L.sound[k]), L.sound[k]).toBe(false);
      }
      for (const k of NOUNS.map((n) => `n:${n}` as const)) {
        const m: Meaning = {subj: {noun: 'cat', plural: false}, verb: 'see', obj: {noun: k.slice(2) as never, plural: true}, past: true};
        const spoken = realizeMorphemes(L.grammar, m).map((w) => w.map((x) => plain(L.sound[x])).join(''));
        for (const w of spoken) expect(isOffensive(w), w).toBe(false);
      }
    }
  });

  it('"small" sounds small and "big" sounds big (front vs open vowels)', () => {
    for (const s of SEEDS) {
      const L = lang(s);
      expect(plain(L.sound['a:small']).replace(/[^aeiou]/g, '')).toMatch(/^[ie]+$/);
      expect(plain(L.sound['a:big']).replace(/[^aeiou]/g, '')).toMatch(/^[aou]+$/);
    }
  });

  it('every profile occurs, and languages sound different from one another', () => {
    const profiles = new Set(SEEDS.map((s) => generatePhonology(streamFor(s, STAGE.phonology)).profile));
    expect([...profiles].sort()).toEqual([...PROFILE_IDS].sort());
    const birds = new Set(SEEDS.map((s) => lang(s).sound['n:bird']));
    expect(birds.size).toBeGreaterThan(SEEDS.length * 0.95);
  });

  it('syllabifies romanised forms', () => {
    expect(syllabify('vethi-ka')).toEqual(['ve', 'thi', 'ka']);
    expect(syllabify('astra')).toEqual(['as', 'tra']);
    expect(syllabify('tursaa')).toEqual(['tur', 'saa']);
    expect(syllabify('ngarrinyu')).toEqual(['nga', 'rri', 'nyu']);
    expect(syllabify('tàngó')).toEqual(['tà', 'ngó']); // ng is one sound
    expect(syllabify('tàmgó')).toEqual(['tàm', 'gó']);
    expect(syllabify('-n')).toEqual(['n']);
  });
});

describe('names', () => {
  it('are one pleasant capitalised word, with a hyphenated lowercase endonym', () => {
    for (const s of SEEDS) {
      const L = lang(s);
      expect(L.name).toMatch(/^[A-Z][a-z]{3,8}$/);
      expect(L.endonym).toMatch(/^[^\sA-Z-]+-[^\sA-Z-]+$/u);
    }
  });

  it('never use or resemble a real language name, an English word, or an offensive one', () => {
    for (const s of SEEDS) {
      const L = lang(s);
      for (const x of [L.name, L.endonym]) {
        expect(resemblesRealLanguage(x), x).toBe(false);
        expect(isOffensive(x), x).toBe(false);
      }
      expect(REAL_LANGUAGES).not.toContain(L.name.toLowerCase());
      expect(ENGLISH.has(L.name.toLowerCase())).toBe(false);
    }
    expect(resemblesRealLanguage('Tamilic')).toBe(true);
    expect(resemblesRealLanguage('Swahili')).toBe(true);
    expect(resemblesRealLanguage('Vethic')).toBe(false);
  });

  it('are varied across seeds', () => {
    expect(new Set(SEEDS.map((s) => lang(s).name)).size).toBeGreaterThan(SEEDS.length * 0.9);
  });
});

describe('works with realize() across tiers', () => {
  const meanings = (seed: number): Meaning[] => {
    const r = streamFor(seed, 999);
    return Array.from({length: 20}, () => {
      const verb = r.pick(VERBS);
      const np = (nouns: readonly (typeof NOUNS)[number][]) => ({noun: r.pick(nouns), plural: r.chance(0.5), adj: r.chance(0.4) ? r.pick(ADJECTIVES) : undefined});
      return {subj: np(ANIMATE), verb, obj: INTRANSITIVE.includes(verb) ? undefined : np(NOUNS), past: r.chance(0.5)};
    });
  };
  it('every realized glyph decodes to exactly the meaning’s morphemes', () => {
    for (const s of SEEDS.slice(0, 100)) {
      const L = lang(s, {obj: s % 2 === 0});
      for (const m of meanings(s)) {
        const used = realize(L, m).flatMap((w) => w.glyphs.map((g) => L.morphemeOf[g]));
        expect(new Set(used)).toEqual(new Set(morphemesOf(m, L.grammar)));
      }
    }
  });
});

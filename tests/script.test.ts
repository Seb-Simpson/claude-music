import {describe, expect, it} from 'vitest';
import {generateScript, glyphDissimilarity, glyphPoints, type ScriptFamily} from '../src/lang/script';

const COUNTS = {roots: 28, affixes: 3};
const NUM = String.raw`-?\d+(?:\.\d+)?`;
const PT = `${NUM} ${NUM}`;
/** Exactly the path grammar the UI may rely on: one M, then L, Q or C segments. */
const PATH = new RegExp(`^M ${PT}(?: (?:L ${PT}|Q ${PT} ${PT}|C ${PT} ${PT} ${PT}))+$`);

const bbox = (pts: [number, number][]) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return {w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
};
const minPair = (gs: {strokes: string[]}[], affix = false) => {
  let m = Infinity;
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) m = Math.min(m, glyphDissimilarity(gs[i], gs[j], {affix}));
  return m;
};

describe('generateScript', () => {
  it('is deterministic in the seed, and seeds differ', () => {
    for (const seed of [1, 42, 20261207, 0xdeadbeef]) expect(generateScript(seed, COUNTS)).toEqual(generateScript(seed, COUNTS));
    expect(generateScript(1, COUNTS).roots).not.toEqual(generateScript(2, COUNTS).roots);
  });

  it('returns the requested counts, with 2-4 strokes per root and 1-2 per affix', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const {roots, affixes} = generateScript(seed, COUNTS);
      expect(roots).toHaveLength(28);
      expect(affixes).toHaveLength(3);
      for (const g of roots) expect(g.strokes.length).toBeGreaterThanOrEqual(2), expect(g.strokes.length).toBeLessThanOrEqual(4);
      for (const g of affixes) expect(g.strokes.length).toBeGreaterThanOrEqual(1), expect(g.strokes.length).toBeLessThanOrEqual(2);
    }
    expect(generateScript(5, {roots: 6, affixes: 0})).toMatchObject({roots: {length: 6}, affixes: {length: 0}});
  });

  it('emits only M/L/Q/C paths with coordinates inside the 0..100 box', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const {roots, affixes} = generateScript(seed, COUNTS);
      for (const d of [...roots, ...affixes].flatMap((g) => g.strokes)) {
        expect(d).toMatch(PATH);
        for (const n of d.match(new RegExp(NUM, 'g'))!.map(Number)) expect(n >= 0 && n <= 100).toBe(true);
      }
    }
  });

  it('uses every family, with a stroke width of 6-8 and a slant in degrees', () => {
    const seen = new Set<ScriptFamily>();
    for (let seed = 1; seed <= 120; seed++) {
      const {style} = generateScript(seed, {roots: 2, affixes: 1});
      seen.add(style.family);
      expect(style.strokeWidth).toBeGreaterThanOrEqual(6);
      expect(style.strokeWidth).toBeLessThanOrEqual(8);
      expect(Math.abs(style.slant)).toBeLessThan(20);
    }
    expect([...seen].sort()).toEqual(['brush', 'hanging', 'incised', 'looped', 'orbital', 'seal']);
  });

  it('roots fill the box; affixes are small marks', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const {roots, affixes} = generateScript(seed, COUNTS);
      for (const g of roots) expect(bbox(glyphPoints(g)).h).toBeGreaterThanOrEqual(50);
      for (const g of affixes) {
        const b = bbox(glyphPoints(g));
        expect(Math.max(b.w, b.h)).toBeLessThanOrEqual(41);
      }
    }
  });

  it('keeps glyphs distinct from one another across 200 seeds', () => {
    // Dissimilarity is the length (box units, graded by distance) of ink one glyph has that the
    // other lacks, in the worse direction; see glyphDissimilarity. 26+ reads as clearly distinct
    // at 36 px; the generator asks for 45 and settles for 32 late in a large set.
    const rootMins: number[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const {roots, affixes} = generateScript(seed, COUNTS);
      const m = minPair(roots);
      rootMins.push(m);
      expect(m).toBeGreaterThan(8); // never a duplicate, even in the worst script
      expect(minPair(affixes, true)).toBeGreaterThan(40);
    }
    rootMins.sort((a, b) => a - b);
    expect(rootMins[Math.floor(rootMins.length * 0.1)]).toBeGreaterThan(19); // 90% of scripts
    expect(rootMins[rootMins.length >> 1]).toBeGreaterThan(24); // the typical script
  });

  it('never throws, over 2,000 seeds', () => {
    for (let seed = 0; seed < 2000; seed++) expect(() => generateScript(seed * 7919 + 13, COUNTS)).not.toThrow();
  }, 120_000);

  it('builds 31 glyphs in under 20 ms on average', () => {
    for (let seed = 1; seed <= 20; seed++) generateScript(seed, COUNTS); // warm up the JIT
    // Best of three batches, so a busy machine (parallel test files) does not make this flaky.
    const batch = (from: number) => {
      const t = performance.now();
      for (let seed = from; seed < from + 30; seed++) generateScript(seed, COUNTS);
      return (performance.now() - t) / 30;
    };
    expect(Math.min(batch(500), batch(600), batch(700))).toBeLessThan(20);
  });
});

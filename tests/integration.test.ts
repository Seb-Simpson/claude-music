import {describe, expect, it} from 'vitest';
import {generateLanguage} from '../src/lang';
import {createEngine} from '../src/puzzle';
import {verifyPuzzle} from '../src/puzzle/verify';
import {solveSteps} from '../src/puzzle/deduce';

const engine = createEngine(generateLanguage);

describe('real language + real puzzle engine', () => {
  it('generates sound, fully reasoned puzzles at every tier', () => {
    const rows: string[] = [];
    for (const tier of [1, 2, 3, 4, 5] as const) {
      const times: number[] = [];
      const labels: Record<string, number> = {};
      for (let seed = 1; seed <= 60; seed++) {
        const t0 = performance.now();
        const p = engine.practice(tier, seed * 7919);
        times.push(performance.now() - t0);
        expect(verifyPuzzle(p).ok).toBe(true);
        expect(solveSteps(p).complete).toBe(true);
        labels[p.difficulty.label] = (labels[p.difficulty.label] ?? 0) + 1;
      }
      times.sort((a, b) => a - b);
      rows.push(`tier ${tier}: mean ${(times.reduce((a, b) => a + b) / times.length).toFixed(1)} ms, p95 ${times[Math.floor(times.length * 0.95)].toFixed(1)} ms, max ${times.at(-1)!.toFixed(1)} ms, ${JSON.stringify(labels)}`);
    }
    console.log(rows.join('\n'));
  }, 120_000);

  it('daily puzzles for a fortnight and all tutorials work', () => {
    for (let d = 0; d < 14; d++) {
      const p = engine.daily(new Date(2026, 11, 7 + d));
      expect(verifyPuzzle(p).ok).toBe(true);
    }
    for (const n of [1, 2, 3] as const) expect(verifyPuzzle(engine.tutorial(n)).ok).toBe(true);
  }, 60_000);
});

describe('hints', () => {
  it('never repeat a grammar step the player has already noted', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const p = engine.practice(5, seed);
      const confirmed = {...p.lang.morphemeOf};
      const noted: import('../src/core/types').Fact[] = [];
      const seen = new Set<string>();
      for (let k = 0; k < 10; k++) {
        const s = engine.nextHint(p, confirmed, noted);
        if (!s) break;
        const key = JSON.stringify(s.fact);
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        noted.push(s.fact);
      }
    }
  }, 60_000);
});

describe('write answers are judged on glyphs, not spacing', () => {
  it('accepts the right glyphs in the right order however they are split into words', async () => {
    const {realize} = await import('../src/core/realize');
    for (const tier of [1, 2, 3, 4, 5] as const)
      for (let seed = 1; seed <= 20; seed++) {
        const p = engine.practice(tier, seed);
        const ti = p.tasks.findIndex((t) => t.kind === 'write');
        const task = p.tasks[ti];
        if (task.kind !== 'write') continue;
        const flat = realize(p.lang, task.meaning).flatMap((w) => w.glyphs);
        expect(engine.checkTask(p, ti, [{glyphs: flat}])).toEqual({ok: true});
        expect(engine.checkTask(p, ti, flat.map((g) => ({glyphs: [g]})))).toEqual({ok: true});
      }
  }, 60_000);

  it('gives the real reason, not a spacing complaint, for a wrong answer typed as one word', async () => {
    const {realize} = await import('../src/core/realize');
    let checked = 0;
    for (const tier of [2, 3, 4, 5] as const)
      for (let seed = 1; seed <= 20; seed++) {
        const p = engine.practice(tier, seed);
        const ti = p.tasks.findIndex((t) => t.kind === 'write');
        const task = p.tasks[ti];
        if (task.kind !== 'write' || !task.meaning.obj) continue;
        const truth = realize(p.lang, task.meaning);
        const swapped = [...truth].reverse();
        if (swapped.flatMap((w) => w.glyphs).join() === truth.flatMap((w) => w.glyphs).join()) continue;
        const v = engine.checkTask(p, ti, [{glyphs: swapped.flatMap((w) => w.glyphs)}]);
        expect(v.ok).toBe(false);
        if (!v.ok) expect(v.reason).not.toMatch(/runs .* together|never a word by itself/);
        checked++;
      }
    expect(checked).toBeGreaterThan(20);
  }, 60_000);
});

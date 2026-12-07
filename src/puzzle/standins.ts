/**
 * TEMPORARY stand-ins for deduce.ts (worker L2a), with its agreed signatures, built on quick.ts.
 * Removed at integration: imports switch to './deduce'.
 */
import type {Fact, GlyphId, MorphemeKey, Puzzle, Step} from '../core/types';
import {type Known, quickNeeded, quickReason, quickRemaining} from './quick';

export function neededFacts(p: Puzzle): Fact[] {
  const need = quickNeeded(p.glossary, p.tasks, p.candidates.includes('obj'));
  const g = p.lang.grammar;
  return [
    ...need.glyphs.map((glyph): Fact => ({kind: 'glyph', glyph, morpheme: p.lang.morphemeOf[glyph]})),
    ...(need.order ? [{kind: 'order', order: g.order} as Fact] : []),
    ...(need.adjAfter ? [{kind: 'adjAfter', value: g.adjAfter} as Fact] : []),
    ...need.affixes.map((affix): Fact => ({kind: 'affixPos', affix, pos: affix === 'obj' ? g.obj! : g[affix]})),
  ];
}

export function solveSteps(p: Puzzle, known: Known = {}): {steps: Step[]; complete: boolean; facts: Fact[]} {
  const r = quickReason(p.corpus, p.candidates, known);
  const need = quickNeeded(p.glossary, p.tasks, p.candidates.includes('obj'));
  return {steps: r.steps, complete: quickRemaining(r, need) === 0, facts: r.steps.map((s) => s.fact)};
}

export function nextHint(p: Puzzle, confirmed: Partial<Record<GlyphId, MorphemeKey>>): Step | null {
  return solveSteps(p, confirmed).steps[0] ?? null;
}

export function explainWrongGuess(p: Puzzle, glyph: GlyphId, morpheme: MorphemeKey): string {
  const i = p.corpus.findIndex((s) => s.words.some((w) => w.glyphs.includes(glyph)));
  return `[[g:${glyph}]] appears in [[s:${i}]], but that doesn't fit [[m:${morpheme}]].`;
}

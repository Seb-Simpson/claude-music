/**
 * A small, fast, sound human-style reasoner. The generator calls it hundreds of times per puzzle
 * to score candidate sentences ("how much of the language would a player work out from this
 * corpus?"), so it avoids allocation-heavy work. It is a proxy only: every puzzle is finally
 * judged by the real reasoner (deduce.ts) and the exact proof (verify.ts).
 *
 * Techniques, applied one step at a time, easiest first:
 *  - lone:     a sentence with one unexplained glyph and one unexplained morpheme pairs them.
 *  - cooccur / affix: a glyph's set of sentences equals exactly one unexplained morpheme's set of
 *              scenes (or the reverse).
 *  - order / adjpos / affixpos: grammar read from a sentence whose relevant glyphs are known.
 *  - order (positional): once the grammar of a word is known, its glyphs are read off by position.
 * Every step is sound given the game's rules (one glyph per morpheme, realize.ts grammar).
 */
import {morphemesOf, orderOf} from '../core/realize';
import type {Affix, AffixPos, Fact, GlyphId, Meaning, MorphemeKey, NP, Order, Sentence, Step, Task, Technique} from '../core/types';

export type Known = Partial<Record<GlyphId, MorphemeKey>>;

export type QuickResult = {
  steps: Step[];
  glyph: Map<GlyphId, MorphemeKey>;
  order?: Order;
  adjAfter?: boolean;
  affixPos: Partial<Record<Affix, AffixPos>>;
};

const isAffix = (k: MorphemeKey): k is Affix => !k.includes(':');
const tok = {g: (g: GlyphId) => `[[g:${g}]]`, s: (i: number) => `[[s:${i}]]`, m: (k: MorphemeKey) => `[[m:${k}]]`};
const listS = (ix: number[]) => (ix.length === 1 ? tok.s(ix[0]) : ix.slice(0, -1).map(tok.s).join(', ') + ' and ' + tok.s(ix[ix.length - 1]));
const bits = (mask: number) => {
  const out: number[] = [];
  for (let i = 0; mask; i++, mask >>>= 1) if (mask & 1) out.push(i);
  return out;
};

/** The morphemes a scene shows, as the player sees them ('obj' only if the candidates include it). */
export const sceneMorphemes = (m: Meaning, objMarked: boolean): MorphemeKey[] => morphemesOf(m).filter((k) => k !== 'obj' || objMarked);

/** Run the reasoner to a fixed point. `known` glyphs are taken as given (no steps for them). */
export function quickReason(corpus: Sentence[], candidates: readonly MorphemeKey[], known: Known = {}): QuickResult {
  const objMarked = candidates.includes('obj');
  const n = corpus.length;
  const scene = corpus.map((s) => sceneMorphemes(s.meaning, objMarked));
  const glyphsOf = corpus.map((s) => [...new Set(s.words.flatMap((w) => w.glyphs))]);

  const P = new Map<GlyphId, number>(); // glyph → bitmask of sentences containing it
  const Q = new Map<MorphemeKey, number>(); // morpheme → bitmask of scenes containing it
  for (let i = 0; i < n; i++) {
    for (const g of glyphsOf[i]) P.set(g, (P.get(g) ?? 0) | (1 << i));
    for (const k of scene[i]) Q.set(k, (Q.get(k) ?? 0) | (1 << i));
  }

  const glyph = new Map<GlyphId, MorphemeKey>();
  const used = new Set<MorphemeKey>();
  for (const [g, k] of Object.entries(known)) if (k && P.has(g)) (glyph.set(g, k), used.add(k));
  const res: QuickResult = {steps: [], glyph, affixPos: {}};
  const step = (technique: Technique, fact: Fact, evidence: number[], text: string) => {
    res.steps.push({technique, fact, evidence, text});
    if (fact.kind === 'glyph') (glyph.set(fact.glyph, fact.morpheme), used.add(fact.morpheme));
    else if (fact.kind === 'order') res.order = fact.order;
    else if (fact.kind === 'adjAfter') res.adjAfter = fact.value;
    else res.affixPos[fact.affix] = fact.pos;
  };
  const inverse = (k: MorphemeKey) => {
    for (const [g, m] of glyph) if (m === k) return g;
    return undefined;
  };
  const wordOf = (i: number, g: GlyphId) => corpus[i].words.findIndex((w) => w.glyphs.includes(g));

  // --- lone: one unexplained glyph, one unexplained morpheme in a sentence.
  const lone = (): boolean => {
    for (let i = 0; i < n; i++) {
      const gs = glyphsOf[i].filter((g) => !glyph.has(g));
      if (gs.length !== 1) continue;
      const ks = scene[i].filter((k) => !used.has(k));
      if (ks.length !== 1) continue;
      step('lone', {kind: 'glyph', glyph: gs[0], morpheme: ks[0]}, [i], `In ${tok.s(i)} every glyph but ${tok.g(gs[0])} is accounted for, and the only part of the scene left unexplained is ${tok.m(ks[0])}.`);
      return true;
    }
    return false;
  };

  // --- cooccur / affix: matching sentence profiles.
  const cooccur = (affixes: boolean): boolean => {
    const freeK = [...Q.keys()].filter((k) => !used.has(k) && isAffix(k) === affixes);
    const freeG = [...P.keys()].filter((g) => !glyph.has(g));
    for (const k of freeK) {
      const q = Q.get(k)!;
      const gs = freeG.filter((g) => P.get(g) === q);
      if (gs.length !== 1) continue;
      // The morpheme must be written somewhere in these sentences, and only one free glyph fits.
      const ev = bits(q);
      const what = affixes ? describeAffix(k as Affix) : `${tok.m(k)} in the scene`;
      step(affixes ? 'affix' : 'cooccur', {kind: 'glyph', glyph: gs[0], morpheme: k}, ev, `${tok.g(gs[0])} appears in exactly ${listS(ev)}: the only ${ev.length === 1 ? 'sentence' : 'sentences'} with ${what}, and no other unexplained glyph does.`);
      return true;
    }
    for (const g of freeG) {
      const p = P.get(g)!;
      const ks = [...Q.keys()].filter((k) => !used.has(k) && Q.get(k) === p);
      if (ks.length !== 1 || isAffix(ks[0]) !== affixes) continue;
      const ev = bits(p);
      step(affixes ? 'affix' : 'cooccur', {kind: 'glyph', glyph: g, morpheme: ks[0]}, ev, `${tok.g(g)} appears in exactly ${listS(ev)}, and ${tok.m(ks[0])} is the only unexplained thing that is in all of those scenes and no others.`);
      return true;
    }
    return false;
  };

  // --- grammar facts read from sentences with known glyphs.
  const grammar = (): boolean => {
    if (!res.order) {
      for (let i = 0; i < n; i++) {
        const m = corpus[i].meaning;
        if (!m.obj) continue;
        const gs = inverse(`n:${m.subj.noun}`), gv = inverse(`v:${m.verb}`), go = inverse(`n:${m.obj.noun}`);
        if (!gs || !gv || !go) continue;
        const pos = {S: wordOf(i, gs), V: wordOf(i, gv), O: wordOf(i, go)};
        const order = (['S', 'V', 'O'] as const).slice().sort((a, b) => pos[a] - pos[b]).join('') as Order;
        step('order', {kind: 'order', order}, [i], `In ${tok.s(i)} we know ${tok.g(gs)} is ${tok.m(`n:${m.subj.noun}`)} (the doer), ${tok.g(gv)} is ${tok.m(`v:${m.verb}`)} and ${tok.g(go)} is ${tok.m(`n:${m.obj.noun}`)}, so sentences run ${orderWords(order)}.`);
        return true;
      }
    }
    if (res.adjAfter === undefined) {
      for (let i = 0; i < n; i++) {
        const m = corpus[i].meaning;
        for (const np of [m.subj, m.obj]) {
          if (!np?.adj) continue;
          const ga = inverse(`a:${np.adj}`), gn = inverse(`n:${np.noun}`);
          if (!ga || !gn) continue;
          const value = wordOf(i, ga) > wordOf(i, gn);
          step('adjpos', {kind: 'adjAfter', value}, [i], `In ${tok.s(i)}, ${tok.g(ga)} (${tok.m(`a:${np.adj}`)}) is its own word ${value ? 'after' : 'before'} ${tok.g(gn)} (${tok.m(`n:${np.noun}`)}): adjectives come ${value ? 'after' : 'before'} their noun.`);
          return true;
        }
      }
    }
    for (const a of ['plural', 'past', 'obj'] as const) {
      if (res.affixPos[a]) continue;
      const ga = inverse(a);
      if (!ga) continue;
      for (let i = 0; i < n; i++) {
        const w = corpus[i].words.find((w) => w.glyphs.includes(ga));
        if (!w) continue;
        const root = w.glyphs.find((g) => glyph.has(g) && !isAffix(glyph.get(g)!));
        if (!root) continue;
        const pos: AffixPos = w.glyphs.indexOf(ga) < w.glyphs.indexOf(root) ? 'prefix' : 'suffix';
        step('affixpos', {kind: 'affixPos', affix: a, pos}, [i], `In ${tok.s(i)}, ${tok.g(ga)} ${describeAffix(a, true)} comes ${pos === 'prefix' ? 'before' : 'after'} ${tok.g(root)} in the same word: it is a ${pos}.`);
        return true;
      }
    }
    return false;
  };

  // --- positional: with the grammar of a word known, read every glyph in it by position.
  const positional = (): boolean => {
    if (!res.order) return false;
    for (let i = 0; i < n; i++) {
      const m = corpus[i].meaning;
      const layout = expectedWords(m, res.order, res.adjAfter, res.affixPos, objMarked);
      if (!layout || layout.length !== corpus[i].words.length) continue;
      for (let w = 0; w < layout.length; w++) {
        const slots = layout[w];
        const glyphs = corpus[i].words[w].glyphs;
        if (!slots || slots.length !== glyphs.length) continue;
        for (let j = 0; j < glyphs.length; j++) {
          const g = glyphs[j], k = slots[j];
          if (glyph.has(g) || used.has(k)) continue;
          const role = slotRole(m, k);
          step('order', {kind: 'glyph', glyph: g, morpheme: k}, [i], `Sentences run ${orderWords(res.order)}, so in ${tok.s(i)} word ${w + 1} is ${role}; ${tok.g(g)} there must be ${tok.m(k)}.`);
          return true;
        }
      }
    }
    return false;
  };

  // Easiest technique first, one step at a time, until nothing more follows.
  const techniques = [lone, () => cooccur(false), grammar, () => cooccur(true), positional];
  for (let guard = 0; guard < 200; guard++) if (!techniques.some((t) => t())) break;
  return res;
}

/**
 * The morpheme slots of each word of a sentence as far as the known grammar fixes them: `null`
 * for a word whose internal layout is still unknown, or `undefined` overall if word roles are.
 */
function expectedWords(m: Meaning, order: Order, adjAfter: boolean | undefined, pos: Partial<Record<Affix, AffixPos>>, objMarked: boolean): (MorphemeKey[] | null)[] | undefined {
  const npWords = (p: NP, isObj: boolean): (MorphemeKey[] | null)[] | undefined => {
    const affixes: Affix[] = [];
    if (p.plural) affixes.push('plural');
    if (isObj && objMarked) affixes.push('obj');
    let noun: MorphemeKey[] | null = [`n:${p.noun}`];
    for (const a of affixes) {
      if (!pos[a]) noun = null;
      else if (noun) noun = pos[a] === 'prefix' ? [a, ...noun] : [...noun, a];
    }
    if (!p.adj) return [noun];
    if (adjAfter === undefined) return undefined;
    return adjAfter ? [noun, [`a:${p.adj}`]] : [[`a:${p.adj}`], noun];
  };
  const verb: MorphemeKey[] | null = !m.past ? [`v:${m.verb}`] : pos.past ? (pos.past === 'prefix' ? ['past', `v:${m.verb}`] : [`v:${m.verb}`, 'past']) : null;
  const out: (MorphemeKey[] | null)[] = [];
  for (const r of orderOf(order, !!m.obj)) {
    const part = r === 'V' ? [verb] : r === 'S' ? npWords(m.subj, false) : npWords(m.obj!, true);
    if (!part) return undefined;
    out.push(...part);
  }
  return out;
}

const slotRole = (m: Meaning, k: MorphemeKey) =>
  k === `v:${m.verb}` || k === 'past' ? 'the action' : m.obj && (k === `n:${m.obj.noun}` || k === `a:${m.obj.adj}` || k === 'obj') ? 'the one it is done to' : 'the doer';

const ROLE = {S: 'doer', V: 'action', O: 'the one acted on'} as const;
export const orderWords = (o: Order) => [...o].map((r) => ROLE[r as 'S' | 'V' | 'O']).join(', then ');

const describeAffix = (a: Affix, short = false) =>
  a === 'plural' ? (short ? '(the plural mark)' : 'more than one of something') : a === 'past' ? (short ? '(the past mark)' : 'a past-time marker') : short ? '(the object mark)' : 'an object';

/** What a puzzle's tasks need proven: every glossary glyph, plus the grammar the tasks use. */
export function quickNeeded(glossary: readonly GlyphId[], tasks: readonly Task[], objMarked: boolean): {glyphs: GlyphId[]; order: boolean; adjAfter: boolean; affixes: Affix[]} {
  const metas = tasks.map((t) => (t.kind === 'write' ? t.meaning : t.choices[t.answer]));
  const ks = new Set(metas.flatMap((m) => sceneMorphemes(m, objMarked)));
  return {
    glyphs: [...glossary],
    order: metas.some((m) => !!m.obj),
    adjAfter: metas.some((m) => !!(m.subj.adj || m.obj?.adj)),
    affixes: (['plural', 'past', 'obj'] as const).filter((a) => ks.has(a)),
  };
}

/** How many needed facts remain unproven after reasoning (0 = complete). */
export function quickRemaining(r: QuickResult, need: ReturnType<typeof quickNeeded>): number {
  let left = need.glyphs.filter((g) => !r.glyph.has(g)).length;
  if (need.order && !r.order) left++;
  if (need.adjAfter && r.adjAfter === undefined) left++;
  for (const a of need.affixes) if (!r.affixPos[a]) left++;
  return left;
}

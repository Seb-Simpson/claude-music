/**
 * The human-style reasoner: Glossa's visible intelligence.
 *
 * It deciphers a corpus the way a careful person would, one step at a time, and explains every
 * step in plain English with the inline tokens documented on `Step` ([[g:..]], [[s:..]], [[m:..]]).
 * It never looks at the solution (`lang.glyphOf`, `lang.morphemeOf`, `lang.grammar`) while
 * reasoning; only `neededFacts` (what the tasks require) and `explainWrongGuess` (to know a guess
 * IS wrong) read it, and the reasons they give still cite corpus evidence only.
 *
 * What the player may assume (and so all this reasoner assumes): each scene is its sentence's
 * meaning; every morpheme is written by exactly one glyph and every glyph writes one morpheme; the
 * grammar is one of the shapes realize.ts can produce (constituent order, adjective as its own word
 * before or after its noun, plural and past as prefix or suffix, an optional object marker outside
 * the plural). Hence a sentence has exactly one glyph per morpheme occurrence in its scene.
 *
 * Techniques, each a sound rule (so every conclusion follows from the corpus and earlier steps):
 *  - lone:      a sentence whose glyphs are all known but one, and whose scene has one thing left.
 *  - cooccur:   a glyph's sentences versus a meaning's scenes (presence, absence and counts).
 *  - affix:     the same, for plural / past / object marking, explained through the feature.
 *  - exclude:   as cooccur, but some rivals are ruled out only because they are already taken.
 *  - order / adjpos / affixpos: grammar read off sentences (known glyphs and word lengths), and
 *               glyphs placed by reading a sentence with the grammar known so far.
 * At each turn the simplest available step is taken (TECHNIQUE_RANK, then fewest sentences).
 */
import {orderOf} from '../core/realize';
import {
  type Affix,
  type AffixPos,
  type Fact,
  type GlyphId,
  type Grammar,
  type Meaning,
  type MorphemeKey,
  type NP,
  type Order,
  type Puzzle,
  type Step,
  TECHNIQUE_RANK,
  type Technique,
} from '../core/types';

// ---------------------------------------------------------------------------------------------
// Prose helpers
// ---------------------------------------------------------------------------------------------

const G = (g: GlyphId) => `[[g:${g}]]`;
const S = (i: number) => `[[s:${i}]]`;
const M = (k: MorphemeKey) => `[[m:${k}]]`;
const isAffix = (k: MorphemeKey): k is Affix => !k.includes(':');

const list = (xs: string[], conj = 'and') => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${conj} ${xs[xs.length - 1]}`);
const listS = (ix: number[]) => list([...ix].sort((a, b) => a - b).map(S));
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** Deterministic variety: the same fact always gets the same wording, different facts vary. */
const pick = <T>(xs: readonly T[], key: string): T => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return xs[(h >>> 0) % xs.length];
};

/** A meaning as something a scene shows: "a [[m:n:bird]]", "the action [[m:v:see]]". */
const thing = (k: MorphemeKey): string => {
  if (k === 'plural') return 'more than one of something';
  if (k === 'past') return 'a past event';
  if (k === 'obj') return 'something being acted on';
  if (k.startsWith('n:')) return `${/^n:[aeiou]/.test(k) ? 'an' : 'a'} ${M(k)}`;
  if (k.startsWith('v:')) return `the action ${M(k)}`;
  return `something ${M(k)}`;
};
/** The same, after "no": "no [[m:n:bird]]", "no [[m:v:see]]". */
const noThing = (k: MorphemeKey): string =>
  k === 'plural' ? 'nothing plural' : k === 'past' ? 'nothing in the past' : k === 'obj' ? 'nothing being acted on' : k.startsWith('a:') ? `nothing ${M(k)}` : `no ${M(k)}`;
/** A morpheme named as a meaning to assign: "[[m:n:bird]]", "the plural marker". */
const asMeaning = (k: MorphemeKey) => (k === 'plural' ? `the plural marker ${M(k)}` : k === 'past' ? `the past marker ${M(k)}` : k === 'obj' ? `the object marker ${M(k)}` : M(k));

const ORDERS: Order[] = ['SVO', 'SOV', 'VSO', 'VOS', 'OVS', 'OSV'];
const ROLE_NAME = {S: 'subject', V: 'verb', O: 'object'} as const;
const orderPhrase = (o: Order) => {
  const [a, b, c] = [...o].map((r) => ROLE_NAME[r as 'S' | 'V' | 'O']);
  return `${a} first, then ${b}, then ${c}`;
};
const grammarPhrase = (f: Fact): string => {
  if (f.kind === 'order') return `the order is ${orderPhrase(f.order)}`;
  if (f.kind === 'adjAfter') return f.value ? 'adjectives follow their noun' : 'adjectives come before their noun';
  if (f.kind === 'affixPos') return `the ${f.affix === 'obj' ? 'object' : f.affix} marker is a ${f.pos}`;
  return '';
};

// ---------------------------------------------------------------------------------------------
// Sentence layouts: realize.ts's word shapes, with the role of every slot
// ---------------------------------------------------------------------------------------------

type Role = 'S' | 'V' | 'O' | 'Sadj' | 'Oadj' | 'Spl' | 'Opl' | 'past' | 'obj';
type Slot = {k: MorphemeKey; role: Role};
const SLOT_NAME: Record<Role, string> = {
  S: "the subject's noun",
  V: 'the verb',
  O: "the object's noun",
  Sadj: "the subject's adjective",
  Oadj: "the object's adjective",
  Spl: "the subject's plural marker",
  Opl: "the object's plural marker",
  past: 'the past marker',
  obj: 'the object marker',
};

/** Mirrors realizeMorphemes (tested to agree), keeping each slot's role. */
export const layout = (g: Grammar, m: Meaning): Slot[][] => {
  const np = (p: NP, isObj: boolean): Slot[][] => {
    let w: Slot[] = [{k: `n:${p.noun}`, role: isObj ? 'O' : 'S'}];
    if (p.plural) {
      const pl: Slot = {k: 'plural', role: isObj ? 'Opl' : 'Spl'};
      w = g.plural === 'prefix' ? [pl, ...w] : [...w, pl];
    }
    if (isObj && g.obj) w = g.obj === 'prefix' ? [{k: 'obj', role: 'obj'}, ...w] : [...w, {k: 'obj', role: 'obj'}];
    if (!p.adj) return [w];
    const a: Slot[] = [{k: `a:${p.adj}`, role: isObj ? 'Oadj' : 'Sadj'}];
    return g.adjAfter ? [w, a] : [a, w];
  };
  let v: Slot[] = [{k: `v:${m.verb}`, role: 'V'}];
  if (m.past) v = g.past === 'prefix' ? [{k: 'past', role: 'past'}, ...v] : [...v, {k: 'past', role: 'past'}];
  const parts = {S: np(m.subj, false), V: [v], O: m.obj ? np(m.obj, true) : []};
  return [...orderOf(g.order, !!m.obj)].flatMap((r) => parts[r as 'S' | 'V' | 'O']);
};

/** Morpheme occurrences of a scene (plural can occur twice). */
const occurrences = (m: Meaning, objMarked: boolean): MorphemeKey[] => {
  const out: MorphemeKey[] = [];
  const np = (p: NP, isObj: boolean) => {
    out.push(`n:${p.noun}`);
    if (p.plural) out.push('plural');
    if (p.adj) out.push(`a:${p.adj}`);
    if (isObj && objMarked) out.push('obj');
  };
  np(m.subj, false);
  out.push(`v:${m.verb}`);
  if (m.past) out.push('past');
  if (m.obj) np(m.obj, true);
  return out;
};

// ---------------------------------------------------------------------------------------------
// Static analysis of a puzzle (no solution peeking)
// ---------------------------------------------------------------------------------------------

type Dim = 'order' | 'adjAfter' | 'plural' | 'past' | 'obj';
type Hyp = {g: Grammar; slots: Slot[][]};
type Sent = {
  i: number;
  meaning: Meaning;
  words: GlyphId[][];
  gc: Map<GlyphId, number>;
  mc: Map<MorphemeKey, number>;
  rel: Record<Dim, boolean>;
  hyps: Hyp[]; // grammars over the relevant dims whose word shapes match the sentence
};
type Ctx = {
  p: Puzzle;
  sents: Sent[];
  glyphs: GlyphId[];
  morphs: MorphemeKey[];
  /** Whether objects carry a marker, read from glyph counts; null if no sentence has an object. */
  objMarked: boolean | null;
  /** Per-sentence occurrence counts as a string key: equal keys mean "exactly the same places". */
  gv: Map<GlyphId, string>;
  mv: Map<MorphemeKey, string>;
};

const analyze = (p: Puzzle): Ctx => {
  // Object marking, by counting: a transitive sentence has one glyph per thing it names, plus one
  // if objects are marked.
  let objMarked: boolean | null = null;
  for (const s of p.corpus) {
    if (!s.meaning.obj) continue;
    const n = s.words.reduce((a, w) => a + w.glyphs.length, 0);
    const extra = n - occurrences(s.meaning, false).length;
    if (extra === 0 || extra === 1) objMarked = objMarked === null ? extra === 1 : objMarked && extra === 1;
  }
  const sents = p.corpus.map((s, i): Sent => {
    const m = s.meaning;
    const words = s.words.map((w) => w.glyphs);
    const gc = new Map<GlyphId, number>();
    for (const g of words.flat()) gc.set(g, (gc.get(g) ?? 0) + 1);
    const mc = new Map<MorphemeKey, number>();
    for (const k of occurrences(m, !!objMarked)) mc.set(k, (mc.get(k) ?? 0) + 1);
    const rel: Record<Dim, boolean> = {
      order: true,
      adjAfter: !!(m.subj.adj || m.obj?.adj),
      plural: m.subj.plural || !!m.obj?.plural,
      past: m.past,
      obj: !!m.obj && !!objMarked,
    };
    const hyps: Hyp[] = [];
    const sides: AffixPos[] = ['prefix', 'suffix'];
    for (const order of ORDERS)
      for (const adjAfter of rel.adjAfter ? [false, true] : [false])
        for (const plural of rel.plural ? sides : (['suffix'] as AffixPos[]))
          for (const past of rel.past ? sides : (['suffix'] as AffixPos[]))
            for (const obj of rel.obj ? sides : [null]) {
              const g: Grammar = {order, adjAfter, plural, past, obj};
              const slots = layout(g, m);
              if (slots.length === words.length && slots.every((w, j) => w.length === words[j].length)) hyps.push({g, slots});
            }
    return {i, meaning: m, words, gc, mc, rel, hyps};
  });
  const seen = new Set(sents.flatMap((s) => s.words.flat()));
  const glyphs = [...p.glossary.filter((g) => seen.has(g)), ...[...seen].filter((g) => !p.glossary.includes(g))];
  const morphs = [...new Set(sents.flatMap((s) => [...s.mc.keys()]))];
  const gv = new Map(glyphs.map((g) => [g, sents.map((s) => s.gc.get(g) ?? 0).join(',')]));
  const mv = new Map(morphs.map((k) => [k, sents.map((s) => s.mc.get(k) ?? 0).join(',')]));
  return {p, sents, glyphs, morphs, objMarked, gv, mv};
};

// ---------------------------------------------------------------------------------------------
// Knowledge state
// ---------------------------------------------------------------------------------------------

type State = {
  g2m: Map<GlyphId, MorphemeKey>;
  m2g: Map<MorphemeKey, GlyphId>;
  order: Order | null;
  adjAfter: boolean | null;
  pos: Partial<Record<Affix, AffixPos>>;
};

const learn = (st: State, f: Fact) => {
  if (f.kind === 'glyph') {
    st.g2m.set(f.glyph, f.morpheme);
    st.m2g.set(f.morpheme, f.glyph);
  } else if (f.kind === 'order') st.order = f.order;
  else if (f.kind === 'adjAfter') st.adjAfter = f.value;
  else st.pos[f.affix] = f.pos;
};

const grammarOk = (s: Sent, g: Grammar, st: State) =>
  (!st.order || g.order === st.order) &&
  (!s.rel.adjAfter || st.adjAfter === null || g.adjAfter === st.adjAfter) &&
  (!s.rel.plural || !st.pos.plural || g.plural === st.pos.plural) &&
  (!s.rel.past || !st.pos.past || g.past === st.pos.past) &&
  (!s.rel.obj || !st.pos.obj || g.obj === st.pos.obj);

/** Do the sentence's glyphs fit these slots, given the glyphs known so far? */
const tokensOk = (s: Sent, slots: Slot[][], st: State): boolean => {
  const local = new Map<GlyphId, MorphemeKey>();
  const back = new Map<MorphemeKey, GlyphId>();
  for (let w = 0; w < slots.length; w++)
    for (let j = 0; j < slots[w].length; j++) {
      const g = s.words[w][j];
      const k = slots[w][j].k;
      const known = st.g2m.get(g);
      if (known !== undefined && known !== k) return false;
      const owner = st.m2g.get(k);
      if (owner !== undefined && owner !== g) return false;
      const lg = local.get(g);
      if (lg !== undefined && lg !== k) return false;
      const lk = back.get(k);
      if (lk !== undefined && lk !== g) return false;
      local.set(g, k);
      back.set(k, g);
    }
  return true;
};

type Reading = {byGrammar: Hyp[]; survivors: Hyp[]};
const readSentence = (s: Sent, st: State, orders?: Set<Order>): Reading => {
  const byGrammar = s.hyps.filter((h) => grammarOk(s, h.g, st) && (!orders || orders.has(h.g.order)));
  return {byGrammar, survivors: byGrammar.filter((h) => tokensOk(s, h.slots, st))};
};

/** Facts learned so far, in a stable order. */
const stateFacts = (st: State): Fact[] => [
  ...[...st.g2m].map(([glyph, morpheme]): Fact => ({kind: 'glyph', glyph, morpheme})),
  ...(st.order ? [{kind: 'order', order: st.order} as Fact] : []),
  ...(st.adjAfter !== null ? [{kind: 'adjAfter', value: st.adjAfter} as Fact] : []),
  ...(Object.entries(st.pos) as [Affix, AffixPos][]).map(([affix, pos]): Fact => ({kind: 'affixPos', affix, pos})),
];

// ---------------------------------------------------------------------------------------------
// Candidate steps
// ---------------------------------------------------------------------------------------------

/** A candidate step. Costly prose is built only for the step actually taken (`make`). */
type Cand = Step & {pref: number; make?: () => string};
const factKey = (f: Fact) =>
  f.kind === 'glyph' ? `g:${f.glyph}` : f.kind === 'order' ? 'order' : f.kind === 'adjAfter' ? 'adjAfter' : `pos:${f.affix}`;

const glyphFact = (glyph: GlyphId, morpheme: MorphemeKey): Fact => ({kind: 'glyph', glyph, morpheme});

/** What is left to write in a scene, for lone steps: "a [[m:n:bird]]", "the plural (more than one [[m:n:dog]])". */
const loneThing = (m: Meaning, k: MorphemeKey) => {
  if (k === 'plural') {
    const ns = [m.subj, m.obj].filter((x) => x?.plural).map((x) => M(`n:${x!.noun}`));
    return `the plural (more than one ${list(ns, 'and more than one')})`;
  }
  if (k === 'past') return 'the past tense';
  if (k === 'obj') return m.obj ? `the object marker (on ${M(`n:${m.obj.noun}`)})` : 'the object marker';
  return thing(k);
};

/** lone: everything in a sentence is known but one glyph, and its scene has one thing left. */
function loneSteps(ctx: Ctx, st: State): Cand[] {
  const out: Cand[] = [];
  for (const s of ctx.sents) {
    const unknownG = [...s.gc.keys()].filter((g) => !st.g2m.has(g));
    if (unknownG.length !== 1) continue;
    const left = [...s.mc.keys()].filter((k) => !st.m2g.has(k));
    if (left.length !== 1) continue;
    const [g] = unknownG;
    const [k] = left;
    const fact = glyphFact(g, k);
    const key = g + k;
    const what = loneThing(s.meaning, k);
    const text = pick(
      [
        `Every glyph in ${S(s.i)} is known except ${G(g)}, and the only part of its scene not yet written is ${what}. So ${G(g)} means ${asMeaning(k)}.`,
        `In ${S(s.i)}, ${G(g)} is the one glyph left unexplained, and ${what} is the one part of the scene still unaccounted for: ${G(g)} means ${asMeaning(k)}.`,
        `${S(s.i)} is nearly solved: only ${G(g)} is unknown, and only ${what} is still unwritten, so ${G(g)} means ${asMeaning(k)}.`,
      ],
      key,
    );
    out.push({technique: 'lone', fact, evidence: [s.i], text, pref: 0});
  }
  return out;
}

type Side = 'g' | 'm';
type CoverProof = {chosen: number[]; taken: string[]};

/**
 * Set-cover proof that x (a glyph on side 'g', a morpheme on side 'm') pairs with t: every rival
 * is ruled out by a sentence where the counts differ, or (if allowTaken) because it is already
 * paired with something else. The first sentence chosen always contains x.
 */
function coverProof(ctx: Ctx, st: State, side: Side, x: string, t: string, allowTaken: boolean): CoverProof | null {
  const cntX = (s: Sent) => (side === 'g' ? (s.gc.get(x) ?? 0) : (s.mc.get(x as MorphemeKey) ?? 0));
  const cntI = (s: Sent, u: string) => (side === 'g' ? (s.mc.get(u as MorphemeKey) ?? 0) : (s.gc.get(u) ?? 0));
  const isTaken = (u: string) => (side === 'g' ? st.m2g.has(u as MorphemeKey) : st.g2m.has(u));
  const items = (side === 'g' ? (ctx.morphs as string[]) : ctx.glyphs).filter((u) => u !== t);
  const kills = ctx.sents.map((s) => new Set(items.filter((u) => cntI(s, u) !== cntX(s))));
  const base = ctx.sents.filter((s) => cntX(s) > 0);
  let best: CoverProof | null = null;
  for (const b of base) {
    const chosen = [b.i];
    let rest = items.filter((u) => !kills[b.i].has(u) && !(allowTaken && isTaken(u)));
    while (rest.length) {
      let bi = -1;
      let bn = 0;
      for (let i = 0; i < kills.length; i++) {
        if (chosen.includes(i)) continue;
        const n = rest.filter((u) => kills[i].has(u)).length;
        if (n > bn) (bn = n), (bi = i);
      }
      if (bi < 0) break;
      chosen.push(bi);
      rest = rest.filter((u) => !kills[bi].has(u));
    }
    if (rest.length) continue;
    // Drop any sentence the others make redundant, keeping at least one that contains x.
    const covers = (set: number[]) => items.every((u) => (allowTaken && isTaken(u)) || set.some((i) => kills[i].has(u)));
    for (const i of [...chosen]) {
      const without = chosen.filter((j) => j !== i);
      if (without.some((j) => cntX(ctx.sents[j]) > 0) && covers(without)) chosen.splice(chosen.indexOf(i), 1);
    }
    const taken = items.filter((u) => isTaken(u) && !chosen.some((i) => kills[i].has(u)));
    if (!best || chosen.length < best.chosen.length || (chosen.length === best.chosen.length && taken.length < best.taken.length)) best = {chosen, taken};
  }
  if (best) best.chosen.sort((a, b) => a - b);
  return best;
}

/** Turn a cover proof into prose. */
function coverText(ctx: Ctx, st: State, side: Side, x: string, t: string, proof: CoverProof): string {
  const cntX = (s: Sent) => (side === 'g' ? (s.gc.get(x) ?? 0) : (s.mc.get(x as MorphemeKey) ?? 0));
  const cntI = (s: Sent, u: string) => (side === 'g' ? (s.mc.get(u as MorphemeKey) ?? 0) : (s.gc.get(u) ?? 0));
  const sent = (i: number) => ctx.sents[i];
  const base = proof.chosen.filter((i) => cntX(sent(i)) > 0);
  const others = proof.chosen.filter((i) => cntX(sent(i)) === 0);
  const shared = (side === 'g' ? (ctx.morphs as string[]) : ctx.glyphs).filter((u) => base.every((i) => cntI(sent(i), u) > 0));
  const rivals = shared.filter((u) => u !== t);
  const name = (u: string) => (side === 'g' ? thing(u as MorphemeKey) : G(u));
  const bare = (u: string) => (side === 'g' ? M(u as MorphemeKey) : G(u));
  const key = x + t;
  const parts: string[] = [];

  // One sentence where x occurs more than once, and only t matches that count.
  if (base.length === 1 && proof.chosen.length === 1 && cntX(sent(base[0])) > 1 && rivals.every((u) => cntI(sent(base[0]), u) !== cntX(sent(base[0])))) {
    const i = base[0];
    const n = times(cntX(sent(i)));
    return side === 'g'
      ? `${G(x)} appears ${n} in ${S(i)}, and the only thing its scene has ${n} is ${thing(t as MorphemeKey)}. So ${G(x)} means ${asMeaning(t as MorphemeKey)}.`
      : `${S(i)} shows ${thing(x as MorphemeKey)} ${n}, and ${G(t)} is the only glyph that appears ${n} in it. So ${G(t)} means ${asMeaning(x as MorphemeKey)}.`;
  }

  // Opening: where x is, and what those sentences have in common.
  if (side === 'g') {
    const where = base.length === 1 ? `${G(x)} appears in ${S(base[0])}` : `${G(x)} appears in ${listS(base)}`;
    if (!rivals.length) parts.push(`${where}, and the only thing ${base.length === 2 ? 'both' : 'all those'} scenes have in common is ${thing(t as MorphemeKey)}.`);
    else if (base.length === 1) parts.push(`${where}, whose scene shows ${list(shared.map(name))}.`);
    else parts.push(`${where}; ${base.length === 2 ? 'both' : 'all of those'} scenes show ${list(shared.map(name))}, and nothing else in common.`);
  } else {
    const all = ctx.sents.filter((s) => cntX(s) > 0).length === base.length;
    const what = thing(x as MorphemeKey);
    const tw = base.length === 1 && cntX(sent(base[0])) > 1 ? ` ${times(cntX(sent(base[0])))}` : '';
    const where = all
      ? `Only ${listS(base)} ${base.length === 1 ? 'shows' : 'show'} ${what}${tw}`
      : base.length === 1
        ? `${S(base[0])} shows ${what}${tw}`
        : `${listS(base)} ${base.length === 2 ? 'both show' : 'all show'} ${what}`;
    if (!rivals.length) parts.push(`${where}, and the only glyph ${base.length === 1 ? 'there' : 'they share'} is ${G(t)}.`);
    else if (base.length === 1) parts.push(`${where}; its glyphs are ${list(shared.map(G))}.`);
    else parts.push(`${where}; the glyphs they share are ${list(shared.map(G))}.`);
  }

  // Rule out each rival, grouped by the sentence that does it.
  const byS = new Map<number, string[]>();
  const taken: string[] = [];
  for (const u of rivals) {
    const i = [...others, ...base].find((j) => cntI(sent(j), u) !== cntX(sent(j)));
    if (i === undefined) taken.push(u);
    else byS.set(i, [...(byS.get(i) ?? []), u]);
  }
  for (const [i, us] of [...byS].sort((a, b) => a[0] - b[0])) {
    const s = sent(i);
    const absent = us.filter((u) => cntX(s) === 0);
    const counted = us.filter((u) => cntX(s) > 0);
    if (absent.length) {
      if (side === 'g') parts.push(`${S(i)} shows ${list(absent.map(name))} but has no ${G(x)}.`);
      else parts.push(`${list(absent.map(G))} also ${absent.length === 1 ? 'appears' : 'appear'} in ${S(i)}, which has ${noThing(x as MorphemeKey)}.`);
    }
    // Count mismatches, grouped by count: "[[m:a:big]] is there twice, but [[g:a]] and [[g:b]] only once".
    const byCount = new Map<number, string[]>();
    for (const u of counted) byCount.set(cntI(s, u), [...(byCount.get(cntI(s, u)) ?? []), u]);
    for (const [c, us2] of byCount) {
      const one = us2.length === 1;
      if (side === 'g') parts.push(`In ${S(i)}, ${G(x)} appears ${times(cntX(s))}, but ${list(us2.map(bare))} ${one ? 'is' : 'are each'} there only ${times(c)}.`);
      else parts.push(`In ${S(i)}, ${M(x as MorphemeKey)} is there ${times(cntX(s))}, but ${list(us2.map(G))} ${one ? 'appears' : 'each appear'} ${times(c)}.`);
    }
  }
  if (taken.length) {
    if (side === 'g') {
      const each = taken.map((u) => `${M(u as MorphemeKey)} is already ${G(st.m2g.get(u as MorphemeKey)!)}`);
      parts.push(`${list(each)}.`.replace(/^./, (c) => c.toUpperCase()));
    } else {
      const each = taken.map((h) => `${G(h)} already means ${M(st.g2m.get(h)!)}`);
      parts.push(`${list(each)}.`.replace(/^./, (c) => c.toUpperCase()));
    }
  }
  if (rivals.length) {
    if (side === 'g') parts.push(pick([`So ${G(x)} means ${asMeaning(t as MorphemeKey)}.`, `That leaves ${asMeaning(t as MorphemeKey)} for ${G(x)}.`, `${G(x)} must be ${asMeaning(t as MorphemeKey)}.`], key));
    else parts.push(pick([`That leaves ${G(t)} for ${asMeaning(x as MorphemeKey)}.`, `So ${asMeaning(x as MorphemeKey)} is written ${G(t)}.`, `${G(t)} must be ${asMeaning(x as MorphemeKey)}.`], key));
  } else if (side === 'g') parts.push(`So ${G(x)} means ${asMeaning(t as MorphemeKey)}.`);
  else parts.push(`So ${G(t)} means ${asMeaning(x as MorphemeKey)}.`);
  return parts.join(' ');
}

/** The feature an affix marks, as the sentences that show it: "where something comes in a group". */
const affixWhere = (a: Affix) =>
  a === 'plural' ? 'the sentences whose scenes show more than one of something' : a === 'past' ? 'the sentences set in the past' : 'the sentences where something is being acted on';

/**
 * Exact-pattern proof, morpheme side: g appears in exactly the sentences that show k, the same
 * number of times, and no other (unknown) glyph does. Natural for affixes.
 */
function patternText(ctx: Ctx, st: State, k: MorphemeKey, g: GlyphId, takenMates: GlyphId[]): {text: string; evidence: number[]} {
  const ev = ctx.sents.filter((s) => (s.mc.get(k) ?? 0) > 0);
  const evidence = ev.map((s) => s.i);
  const twice = ev.filter((s) => (s.mc.get(k) ?? 0) > 1).map((s) => s.i);
  const others = takenMates.length ? `, and apart from ${list(takenMates.map((h) => `${G(h)} (already ${M(st.g2m.get(h)!)})`))} no other glyph does` : ', and no other glyph does';
  let text: string;
  if (isAffix(k)) {
    const tw = twice.length ? ` (twice in ${listS(twice)}, where both nouns are plural)` : '';
    const lead = `${G(g)} appears exactly in ${affixWhere(k)}: ${listS(evidence)}${tw}${others}.`;
    const extra = k === 'obj' ? ' Each of those sentences has one glyph more than its scene has things to name: the extra one marks the object.' : '';
    const end = k === 'plural' ? `So ${G(g)} marks the plural ${M(k)}.` : k === 'past' ? `So ${G(g)} marks the past ${M(k)}.` : `So ${G(g)} is the object marker ${M(k)}.`;
    text = `${lead}${extra} ${end}`;
  } else {
    const tw = twice.length ? ` (twice in ${listS(twice)})` : '';
    const only = evidence.length === 1 ? `Only ${S(evidence[0])} shows ${thing(k)}` : `${listS(evidence)} are the only sentences that show ${thing(k)}`;
    const glyphPart = evidence.length === 1 ? `the only glyph found there and nowhere else` : `the only glyph found in ${evidence.length === 2 ? 'both' : 'all of them'}${tw} and nowhere else`;
    const mates = takenMates.length ? `, apart from ${list(takenMates.map((h) => `${G(h)} (already ${M(st.g2m.get(h)!)})`))}` : '';
    text = `${only}, and ${G(g)} is ${glyphPart}${mates}. So ${G(g)} means ${M(k)}.`;
  }
  return {text, evidence};
}

/** cooccur / affix / exclude candidates from presence, absence and counts. */
function patternSteps(ctx: Ctx, st: State): Cand[] {
  const out: Cand[] = [];
  const {gv, mv} = ctx;
  for (const g of ctx.glyphs) {
    if (st.g2m.has(g)) continue;
    const mates = ctx.morphs.filter((k) => mv.get(k) === gv.get(g));
    const free = mates.filter((k) => !st.m2g.has(k));
    if (free.length !== 1) continue;
    const k = free[0];
    const pure = mates.length === 1; // no rival shares the pattern: provable from sentences alone
    const fact = glyphFact(g, k);
    const tech: Technique = !pure ? 'exclude' : isAffix(k) ? 'affix' : 'cooccur';
    for (const side of ['g', 'm'] as Side[]) {
      const [x, t] = side === 'g' ? [g, k] : [k, g];
      const proof = coverProof(ctx, st, side, x, t, !pure);
      if (!proof) continue;
      out.push({technique: proof.taken.length ? 'exclude' : tech === 'exclude' ? 'exclude' : tech, fact, evidence: proof.chosen, text: '', make: () => coverText(ctx, st, side, x, t, proof), pref: isAffix(k) ? 2 : side === 'm' ? 0 : 1});
    }
    // The exact-pattern explanation, from the morpheme's side.
    const gMates = ctx.glyphs.filter((h) => h !== g && gv.get(h) === mv.get(k));
    // The prose says "appears in exactly those sentences", so no other glyph may share the
    // presence pattern (ignoring counts) unless it is named as already known.
    const support = (v: string) => v.split(',').map((n) => (n === '0' ? 0 : 1)).join('');
    const lookalikes = ctx.glyphs.filter((h) => h !== g && !gMates.includes(h) && support(gv.get(h)!) === support(mv.get(k)!));
    if (!lookalikes.length && gMates.every((h) => st.g2m.has(h))) {
      const {text, evidence} = patternText(ctx, st, k, g, gMates);
      out.push({technique: gMates.length ? 'exclude' : tech, fact, evidence, text, pref: isAffix(k) ? 0 : 3});
    }
  }
  return out;
}

const dimFact = (d: Dim, h: Grammar): Fact =>
  d === 'order' ? {kind: 'order', order: h.order} : d === 'adjAfter' ? {kind: 'adjAfter', value: h.adjAfter} : {kind: 'affixPos', affix: d, pos: (d === 'obj' ? h.obj : h[d]) as AffixPos};
const dimVal = (d: Dim, h: Grammar) => String(d === 'order' ? h.order : d === 'adjAfter' ? h.adjAfter : h[d]);
const dimKnown = (d: Dim, st: State) => (d === 'order' ? st.order !== null : d === 'adjAfter' ? st.adjAfter !== null : !!st.pos[d]);

/** Pairwise constituent relations shared by a set of orders: "the subject before the verb". */
const relations = (orders: Order[], transitive: boolean): string[] => {
  const pairs: ['S' | 'V' | 'O', 'S' | 'V' | 'O'][] = transitive ? [['S', 'V'], ['S', 'O'], ['V', 'O']] : [['S', 'V']];
  const rel: ['S' | 'V' | 'O', 'S' | 'V' | 'O'][] = [];
  for (const [a, b] of pairs) {
    const before = orders.map((o) => orderOf(o, transitive).indexOf(a) < orderOf(o, transitive).indexOf(b));
    if (before.every(Boolean)) rel.push([a, b]);
    else if (before.every((x) => !x)) rel.push([b, a]);
  }
  // Two relations sharing an end read better as "first" or "last".
  if (transitive && rel.length === 2) {
    if (rel[0][0] === rel[1][0]) return [`the ${ROLE_NAME[rel[0][0]]} first`];
    if (rel[0][1] === rel[1][1]) return [`the ${ROLE_NAME[rel[0][1]]} last`];
  }
  return rel.map(([a, b]) => `the ${ROLE_NAME[a]} before the ${ROLE_NAME[b]}`);
};

/** The word index holding a known glyph for morpheme k in a sentence, if it is in exactly one word. */
const wordOf = (s: Sent, st: State, k: MorphemeKey): number | null => {
  const g = st.m2g.get(k);
  if (!g) return null;
  const ws = s.words.flatMap((w, i) => (w.includes(g) ? [i] : []));
  return ws.length === 1 ? ws[0] : null;
};

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/** Where the known root words of a sentence stand: "the subject [[m:n:horse]] is the third of four words". */
const locatedPhrase = (s: Sent, st: State): string => {
  const m = s.meaning;
  const items: {k: MorphemeKey; role: string}[] = [{k: `n:${m.subj.noun}`, role: 'the subject'}, {k: `v:${m.verb}`, role: 'the verb'}];
  if (m.obj) items.push({k: `n:${m.obj.noun}`, role: 'the object'});
  if (m.subj.adj && m.subj.adj !== m.obj?.adj) items.push({k: `a:${m.subj.adj}`, role: "the subject's adjective"});
  if (m.obj?.adj && m.obj.adj !== m.subj.adj) items.push({k: `a:${m.obj.adj}`, role: "the object's adjective"});
  const found = items
    .map((x) => ({...x, w: s.mc.get(x.k) === 1 ? wordOf(s, st, x.k) : null}))
    .filter((x): x is {k: MorphemeKey; role: string; w: number} => x.w !== null)
    .sort((a, b) => a.w - b.w);
  if (!found.length) return '';
  const n = s.words.length;
  const parts = found.map((x, i) => (i === 0 ? `${x.role} ${M(x.k)} is the ${ORDINAL[x.w]} of ${NUMBER[n]} words` : `${x.role} ${M(x.k)} the ${ORDINAL[x.w]}`));
  return list(parts);
};

/**
 * What a sentence's word lengths give away: "its two-glyph word can only be the subject,
 * [[m:n:cat]] with its plural marker". Only words whose part is the same in every reading.
 */
const shapeHint = (s: Sent, survivors: Hyp[]): string => {
  const hints: string[] = [];
  const lens = s.words.map((w) => w.length);
  s.words.forEach((w, i) => {
    if (w.length < 2) return;
    const roots = new Set(survivors.map((h) => h.slots[i].find((x) => x.role === 'S' || x.role === 'V' || x.role === 'O')?.role ?? '-'));
    if (roots.size !== 1) return;
    const role = [...roots][0] as 'S' | 'V' | 'O' | '-';
    if (role === '-') return;
    const root = survivors[0].slots[i].find((x) => x.role === role)!.k;
    const marks = survivors[0].slots[i].filter((x) => x.role !== role).map((x) => (x.k === 'plural' ? 'plural' : x.k === 'past' ? 'past' : 'object'));
    const which = lens.filter((n) => n === w.length).length === 1 ? `its ${NUMBER[w.length]}-glyph word` : `its ${ORDINAL[i]} word`;
    hints.push(`${which} can only be the ${ROLE_NAME[role]}, ${M(root)} with its ${list(marks)} marker${marks.length > 1 ? 's' : ''}`);
  });
  return list(hints);
};

/** Describe what one sentence says about a grammar dimension. */
function grammarEvidence(s: Sent, st: State, d: Dim, survivors: Hyp[], usedGlyphs: boolean): string {
  const m = s.meaning;
  const fallback = (what: string) => {
    const known = usedGlyphs ? locatedPhrase(s, st) : '';
    const shape = shapeHint(s, survivors);
    const facts = [known, shape].filter(Boolean);
    if (facts.length) return `In ${S(s.i)}, ${list(facts)}; that only fits ${what}.`;
    return `In ${S(s.i)}, the word lengths${usedGlyphs ? ' and the glyphs we know' : ''} only fit ${what}.`;
  };
  if (d === 'order') {
    const allowed = [...new Set(survivors.map((h) => h.g.order))];
    const transitive = !!m.obj;
    const located: {r: 'S' | 'V' | 'O'; w: number; k: MorphemeKey}[] = [];
    const sw = m.obj && m.obj.noun === m.subj.noun ? null : wordOf(s, st, `n:${m.subj.noun}`);
    if (sw !== null) located.push({r: 'S', w: sw, k: `n:${m.subj.noun}`});
    const vw = wordOf(s, st, `v:${m.verb}`);
    if (vw !== null) located.push({r: 'V', w: vw, k: `v:${m.verb}`});
    if (m.obj && m.obj.noun !== m.subj.noun) {
      const ow = wordOf(s, st, `n:${m.obj.noun}`);
      if (ow !== null) located.push({r: 'O', w: ow, k: `n:${m.obj.noun}`});
    }
    located.sort((a, b) => a.w - b.w);
    // Orders consistent with the located words alone.
    const byRoots = ORDERS.filter((o) => {
      const seq = orderOf(o, transitive);
      return located.every((a, i) => located.slice(i + 1).every((b) => seq.indexOf(a.r) < seq.indexOf(b.r)));
    });
    const sameSet = byRoots.length === allowed.length;
    const names = located.map((l) => `${M(l.k)} (${ROLE_NAME[l.r]})`);
    const seen = located.length === 2 ? `In ${S(s.i)}, ${names[0]} comes before ${names[1]}` : `In ${S(s.i)}, ${list(names)} come in that order`;
    if (located.length >= 2 && sameSet) return `${seen}.`;
    const rel = relations(allowed, transitive);
    const dash = (o: Order) => [...orderOf(o, transitive)].map((r) => ROLE_NAME[r as 'S' | 'V' | 'O']).join('–');
    const fit = allowed.length === 1 && transitive ? 'one order' : rel.length ? list(rel) : list([...new Set(allowed.map(dash))], 'or');
    if (located.length >= 2) return `${seen}, and its word lengths only fit ${fit}.`;
    return fallback(fit);
  }
  const val = survivors[0].g;
  if (d === 'adjAfter') {
    const phrase = val.adjAfter ? 'adjectives after their noun' : 'adjectives before their noun';
    for (const np of [m.subj, m.obj]) {
      if (!np?.adj || (m.subj.adj && m.obj?.adj === m.subj.adj)) continue;
      const aw = wordOf(s, st, `a:${np.adj}`);
      const nw = m.obj && m.obj.noun === m.subj.noun ? null : wordOf(s, st, `n:${np.noun}`);
      if (aw !== null && nw !== null && Math.abs(aw - nw) === 1 && (aw > nw) === val.adjAfter)
        return `In ${S(s.i)}, ${M(`a:${np.adj}`)} comes right ${aw > nw ? 'after' : 'before'} ${M(`n:${np.noun}`)}.`;
    }
    return fallback(phrase);
  }
  // Affix position.
  const a = d as Affix;
  const pos = (a === 'obj' ? val.obj : val[a]) as AffixPos;
  const g = st.m2g.get(a);
  if (g) {
    for (const w of s.words) {
      const j = w.indexOf(g);
      if (j < 0 || w.length < 2) continue;
      if (j === 0 && pos === 'prefix') return `In ${S(s.i)}, ${G(g)} (${M(a)}) begins its word.`;
      if (j === w.length - 1 && pos === 'suffix') return `In ${S(s.i)}, ${G(g)} (${M(a)}) ends its word.`;
    }
  }
  return fallback(`the ${a === 'obj' ? 'object' : a} marker as a ${pos}`);
}

/**
 * How a sentence must read, word by word, given the readings that survive: "must read [[m:n:cat]],
 * [[m:n:bird]], [[m:v:see]]". A word whose content is fixed but whose inner order is not yet known
 * is shown as "[[m:plural]] and [[m:n:dog]] (in some order)"; an undetermined word as "?".
 */
const readingOf = (hs: Hyp[]): string | null => {
  const h0 = hs[0].slots;
  const key = (ws: Slot[]) => ws.map((x) => x.k).sort().join(' ');
  const parts: string[] = [];
  for (let a = 0; a < h0.length; a++) {
    if (hs.every((h) => h.slots[a].every((x, b) => x.k === h0[a][b].k))) parts.push(h0[a].map((x) => M(x.k)).join('-'));
    else if (hs.every((h) => key(h.slots[a]) === key(h0[a]))) parts.push(`${list(h0[a].map((x) => M(x.k)))} (in some order)`);
    else return null;
  }
  return parts.join(', ');
};

/**
 * Glyphs placed by reading one sentence: a token whose meaning is the same in every reading that
 * survives. `lead` (with its evidence) prefixes reasoning the reading relies on, e.g. a partial
 * word order worked out from other sentences.
 */
function placements(ctx: Ctx, st: State, reads: Reading[], out: Cand[], lead?: {text: string; evidence: number[]; relation: string}) {
  const grammarKnown = stateFacts(st).filter((f) => f.kind !== 'glyph');
  ctx.sents.forEach((s, si) => {
    const {byGrammar, survivors} = reads[si];
    if (!survivors.length) return;
    const usedGlyphs = survivors.length < byGrammar.length;
    for (let w = 0; w < s.words.length; w++)
      for (let j = 0; j < s.words[w].length; j++) {
        const g = s.words[w][j];
        if (st.g2m.has(g)) continue;
        const slot = survivors[0].slots[w][j];
        if (!survivors.every((h) => h.slots[w][j].k === slot.k)) continue;
        if (out.some((c) => c.fact.kind === 'glyph' && c.fact.glyph === g && c.evidence.includes(s.i))) continue;
        const relevantKnown = grammarKnown.filter((f) => f.kind === 'order' || (f.kind === 'adjAfter' ? s.rel.adjAfter : f.kind === 'affixPos' && s.rel[f.affix]));
        const lengths = list(s.words.map((ww) => String(ww.length)));
        const known = relevantKnown.map(grammarPhrase);
        const glyphsToo = usedGlyphs ? ', and given the glyphs already known there' : '';
        const why = lead
          ? `With that${known.length ? `, and since ${list(known)}` : ''}${glyphsToo}`
          : known.length
            ? `${pick(['Since', 'Because', 'Knowing that'], g + s.i)} ${list(known)}${glyphsToo}`
            : `Going by its word lengths (${lengths} glyphs)${usedGlyphs ? ' and the glyphs already known in it' : ''}`;
        const reading = readingOf(survivors);
        const body = reading
          ? `${why}, ${S(s.i)} must read ${reading}. ${pick(
              [`That puts ${G(g)} on ${asMeaning(slot.k)}.`, `So ${G(g)}, as ${SLOT_NAME[slot.role]}, means ${M(slot.k)}.`, `${G(g)} stands for ${SLOT_NAME[slot.role]}: ${M(slot.k)}.`],
              g + slot.k,
            )}`
          : `${why}, ${S(s.i)} can only be read with ${G(g)} as ${SLOT_NAME[slot.role]}. So ${G(g)} means ${M(slot.k)}.`;
        // Named for the grammar that does the work: the order, adjective side or affix side known
        // for this sentence; from word lengths alone it is the shape of affixed words.
        const technique: Technique =
          lead || relevantKnown.some((f) => f.kind === 'order')
            ? 'order'
            : relevantKnown.some((f) => f.kind === 'adjAfter') && slot.k.startsWith('a:')
              ? 'adjpos'
              : 'affixpos';
        const evidence = lead ? [...new Set([...lead.evidence, s.i])].sort((a, b) => a - b) : [s.i];
        out.push({technique, fact: glyphFact(g, slot.k), evidence, text: lead ? `${lead.text} ${body}` : body, pref: 1});
      }
  });
}

/** The orders each sentence still allows, and the fewest sentences that narrow them to `target`. */
const orderNarrowing = (ctx: Ctx, reads: Reading[], target: Order[]) => {
  const per = ctx.sents.map((s, si) => ({s, r: reads[si], vals: new Set(reads[si].survivors.map((h) => h.g.order))})).filter((x) => x.r.survivors.length);
  const chosen: typeof per = [];
  let left = [...ORDERS];
  while (left.length > target.length) {
    let best: (typeof per)[number] | null = null;
    let bestLeft = left;
    for (const x of per) {
      if (chosen.includes(x)) continue;
      const l = left.filter((v) => x.vals.has(v));
      if (l.length < bestLeft.length) (best = x), (bestLeft = l);
    }
    if (!best) break;
    chosen.push(best);
    left = bestLeft;
  }
  return chosen.sort((a, b) => a.s.i - b.s.i);
};

/**
 * exclude, by position: a glyph's sentences narrow it to a few meanings that share its pattern
 * exactly, and where it stands in one sentence rules out all but one of them.
 */
function positionSteps(ctx: Ctx, st: State, reads: Reading[]): Cand[] {
  const out: Cand[] = [];
  for (const g of ctx.glyphs) {
    if (st.g2m.has(g)) continue;
    const mates = ctx.morphs.filter((k) => ctx.mv.get(k) === ctx.gv.get(g));
    const free = mates.filter((k) => !st.m2g.has(k));
    if (free.length < 2) continue;
    let best: {s: Sent; dom: MorphemeKey[]; roles: Set<Role>} | null = null;
    for (const s of ctx.sents) {
      if (!s.gc.has(g) || !reads[s.i].survivors.length) continue;
      const w = s.words.findIndex((ww) => ww.includes(g));
      const j = s.words[w].indexOf(g);
      const dom = [...new Set(reads[s.i].survivors.map((h) => h.slots[w][j].k))];
      const inter = free.filter((k) => dom.includes(k));
      if (inter.length !== 1) continue;
      if (!best || dom.length < best.dom.length) best = {s, dom, roles: new Set(reads[s.i].survivors.map((h) => h.slots[w][j].role))};
    }
    if (!best) continue;
    const k = free.find((x) => best!.dom.includes(x))!;
    const support = ctx.sents.filter((s) => s.gc.has(g)).map((s) => s.i);
    const taken = mates.filter((x) => st.m2g.has(x));
    const r = [...best.roles];
    const place = r.every((x) => x === 'S' || x === 'Spl')
      ? "the subject's word"
      : r.every((x) => x === 'O' || x === 'Opl' || x === 'obj')
        ? "the object's word"
        : r.every((x) => x === 'V' || x === 'past')
          ? "the verb's word"
          : 'its place';
    const takenNote = taken.length ? ` (${list(taken.map((x) => `${M(x)} is already ${G(st.m2g.get(x)!)}`))})` : '';
    const text =
      `${G(g)} appears in exactly the same sentences as ${list(free.map(M), 'and')} (${listS(support)})${takenNote}, so it is one of ${free.length === 2 ? 'the two' : 'those'}. ` +
      `But in ${S(best.s.i)} it stands in ${place}, which can only hold ${list(best.dom.map(M), 'or')}. So ${G(g)} means ${asMeaning(k)}.`;
    const evidence = [...new Set([...support, best.s.i])].sort((a, b) => a - b);
    out.push({technique: 'exclude', fact: glyphFact(g, k), evidence, text, pref: 2});
  }
  return out;
}

/** Grammar facts (order, adjective position, affix positions) and glyphs placed by reading. */
function readingSteps(ctx: Ctx, st: State): Cand[] {
  const out: Cand[] = [];
  const reads = ctx.sents.map((s) => readSentence(s, st));
  placements(ctx, st, reads, out);
  out.push(...positionSteps(ctx, st, reads));

  // A partial word order (say, "the subject comes before the verb") can already place glyphs.
  if (!st.order) {
    const allowed = ORDERS.filter((o) => reads.every((r) => !r.survivors.length || r.survivors.some((h) => h.g.order === o)));
    if (allowed.length > 1 && allowed.length < ORDERS.length) {
      const narrowed = ctx.sents.map((s) => readSentence(s, st, new Set(allowed)));
      const extra: Cand[] = [];
      placements(ctx, st, narrowed, extra, {text: '', evidence: [], relation: ''});
      const fresh = extra.filter((c) => !out.some((o) => o.fact.kind === 'glyph' && c.fact.kind === 'glyph' && o.fact.glyph === c.fact.glyph));
      if (fresh.length) {
        const chosen = orderNarrowing(ctx, reads, allowed);
        const rel = relations(allowed, true);
        const relation = list(rel);
        const lines = chosen.map((x) => grammarEvidence(x.s, st, 'order', x.r.survivors, x.r.survivors.length < x.r.byGrammar.length));
        const lead = {text: `${lines.join(' ')} So the language puts ${relation}.`, evidence: chosen.map((x) => x.s.i), relation: relation};
        const again: Cand[] = [];
        placements(ctx, st, narrowed, again, lead);
        out.push(...again.filter((c) => fresh.some((f) => factKey(f.fact) === factKey(c.fact))));
      }
    }
  }

  // Grammar dimensions: intersect what each sentence allows.
  const dims: Dim[] = ['order', 'adjAfter', 'plural', 'past', 'obj'];
  for (const d of dims) {
    if (dimKnown(d, st)) continue;
    const per = ctx.sents
      .map((s, si) => ({s, r: reads[si], vals: new Set(reads[si].survivors.map((h) => dimVal(d, h.g)))}))
      .filter((x) => x.s.rel[d] && x.r.survivors.length);
    if (!per.length) continue;
    let all = [...per[0].vals];
    for (const x of per) all = all.filter((v) => x.vals.has(v));
    if (all.length !== 1) continue;
    // Fewest sentences that pin it down, greedily.
    const chosen: typeof per = [];
    let left = d === 'order' ? ORDERS.map(String) : d === 'adjAfter' ? ['false', 'true'] : ['prefix', 'suffix'];
    const pool = [...per].sort((a, b) => a.vals.size - b.vals.size || a.s.i - b.s.i);
    while (left.length > 1) {
      let best = pool[0];
      let bestLeft = left;
      for (const x of pool) {
        if (chosen.includes(x)) continue;
        const l = left.filter((v) => x.vals.has(v));
        if (l.length < bestLeft.length) (best = x), (bestLeft = l);
      }
      if (bestLeft.length === left.length) break;
      chosen.push(best);
      left = bestLeft;
    }
    if (left.length !== 1) continue;
    chosen.sort((a, b) => a.s.i - b.s.i);
    const h = per[0].r.survivors.find((x) => dimVal(d, x.g) === all[0])!.g;
    const fact = dimFact(d, h);
    const lines = chosen.map((x) => grammarEvidence(x.s, st, d, x.r.survivors, x.r.survivors.length < x.r.byGrammar.length));
    let concl: string;
    if (fact.kind === 'order') concl = chosen.length > 1 ? `Only one order fits ${chosen.length === 2 ? 'both' : 'all of these'}: ${orderPhrase(fact.order)}.` : `So the order is ${orderPhrase(fact.order)}.`;
    else if (fact.kind === 'adjAfter') concl = fact.value ? 'So adjectives follow their noun.' : 'So adjectives come before their noun.';
    else if (fact.kind === 'affixPos') concl = `So the ${fact.affix === 'obj' ? 'object' : fact.affix} marker is a ${fact.pos}.`;
    else continue;
    const technique: Technique = d === 'order' ? 'order' : d === 'adjAfter' ? 'adjpos' : 'affixpos';
    out.push({technique, fact, evidence: chosen.map((x) => x.s.i), text: `${lines.join(' ')} ${concl}`, pref: 1});
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------

type Need = {glyphs: GlyphId[]; order: boolean; svOnly: boolean; adjAfter: boolean; affixes: Affix[]};

/** What the tasks need proven, without the solution: every glossary glyph and the grammar used. */
const needOf = (ctx: Ctx): Need => {
  const metas = ctx.p.tasks.map((t) => (t.kind === 'write' ? t.meaning : t.choices[t.answer]));
  const transitive = metas.some((m) => !!m.obj);
  const affixes = new Set<Affix>();
  for (const m of metas) {
    if (m.subj.plural || m.obj?.plural) affixes.add('plural');
    if (m.past) affixes.add('past');
    if (m.obj && ctx.objMarked) affixes.add('obj');
  }
  return {
    glyphs: ctx.glyphs,
    order: transitive,
    // An intransitive write task still needs to know whether the subject or the verb comes first.
    svOnly: !transitive && ctx.p.tasks.some((t) => t.kind === 'write'),
    adjAfter: metas.some((m) => !!(m.subj.adj || m.obj?.adj)),
    affixes: [...affixes],
  };
};

/** Is the subject/verb order settled, even without the full order? */
const svKnown = (ctx: Ctx, st: State) => {
  if (st.order) return true;
  const ok = ORDERS.filter((o) => ctx.sents.every((s) => readSentence(s, st).survivors.some((h) => h.g.order === o)));
  const rel = new Set(ok.map((o) => o.indexOf('S') < o.indexOf('V')));
  return ok.length > 0 && rel.size === 1;
};

const isComplete = (ctx: Ctx, st: State, need: Need) =>
  need.glyphs.every((g) => st.g2m.has(g)) &&
  (!need.order || !!st.order) &&
  (!need.svOnly || svKnown(ctx, st)) &&
  (!need.adjAfter || st.adjAfter !== null) &&
  need.affixes.every((a) => !!st.pos[a]);

/**
 * What the tasks require: a glyph fact for every glossary glyph (the player deciphers the whole
 * glossary), the word order if a task sentence has an object, adjective position if it has an
 * adjective, and the position of each affix it uses. (An intransitive-only write task needs just
 * the subject/verb order, which has no Fact kind; solveSteps checks it internally.)
 */
export function neededFacts(p: Puzzle): Fact[] {
  const ctx = analyze(p);
  const need = needOf(ctx);
  const g = p.lang.grammar;
  return [
    ...need.glyphs.map((glyph) => glyphFact(glyph, p.lang.morphemeOf[glyph])),
    ...(need.order ? [{kind: 'order', order: g.order} as Fact] : []),
    ...(need.adjAfter ? [{kind: 'adjAfter', value: g.adjAfter} as Fact] : []),
    ...need.affixes.map((affix): Fact => ({kind: 'affixPos', affix, pos: (affix === 'obj' ? g.obj : g[affix]) as AffixPos})),
  ];
}

const better = (a: Cand, b: Cand) =>
  TECHNIQUE_RANK[a.technique] - TECHNIQUE_RANK[b.technique] ||
  a.evidence.length - b.evidence.length ||
  (a.fact.kind === 'glyph' ? 0 : 1) - (b.fact.kind === 'glyph' ? 0 : 1) ||
  a.pref - b.pref;

/**
 * Teaching preference: an affix glyph (plural, past, object) that the feature pattern alone proves
 * ("appears exactly where the scene shows more than one") is explained that way, not by reading
 * it off a sentence with the grammar known (order / adjpos / affixpos placements), which is sound
 * but teaches less. Lone steps are kept: they are the simplest of all.
 */
const READING: ReadonlySet<Technique> = new Set(['order', 'adjpos', 'affixpos']);
function preferFeatureProofs(cands: Cand[]): Cand[] {
  const byPattern = new Set(cands.filter((c) => c.technique === 'affix' && c.fact.kind === 'glyph').map((c) => factKey(c.fact)));
  if (!byPattern.size) return cands;
  return cands.filter((c) => !(c.fact.kind === 'glyph' && READING.has(c.technique) && byPattern.has(factKey(c.fact))));
}

type Known = Fact[] | Partial<Record<GlyphId, MorphemeKey>>;
const toFacts = (k: Known | undefined): Fact[] =>
  !k ? [] : Array.isArray(k) ? k : (Object.entries(k).filter(([, m]) => m) as [GlyphId, MorphemeKey][]).map(([g, m]) => glyphFact(g, m));

/**
 * Full human-style deduction from `known` (facts taken as given; no steps are produced for them)
 * until the tasks are doable or no sound step is left. Each step is the simplest available.
 * `complete`: every glossary glyph and every grammar fact the tasks need is determined.
 * `facts`: everything established, the given facts included.
 */
export function solveSteps(p: Puzzle, known?: Known): {steps: Step[]; complete: boolean; facts: Fact[]} {
  const ctx = analyze(p);
  const st: State = {g2m: new Map(), m2g: new Map(), order: null, adjAfter: null, pos: {}};
  for (const f of toFacts(known)) learn(st, f);
  const need = needOf(ctx);
  const steps: Step[] = [];
  while (!isComplete(ctx, st, need)) {
    const cands = preferFeatureProofs([...loneSteps(ctx, st), ...patternSteps(ctx, st), ...readingSteps(ctx, st)]);
    if (!cands.length) break;
    let best = cands[0];
    for (const c of cands) if (better(c, best) < 0 || (better(c, best) === 0 && factKey(c.fact) < factKey(best.fact))) best = c;
    const step: Step = {technique: best.technique, fact: best.fact, evidence: best.evidence, text: best.make ? best.make() : best.text};
    steps.push(step);
    learn(st, step.fact);
  }
  return {steps, complete: isComplete(ctx, st, need), facts: stateFacts(st)};
}

/**
 * The easiest next deduction given what the player has confirmed. Grammar steps are not something
 * the player confirms, so a glyph step that relies on grammar worked out along the way carries that
 * reasoning in front of its own. When every glyph is known, the next grammar step the tasks need.
 */
export function nextHint(p: Puzzle, confirmed: Partial<Record<GlyphId, MorphemeKey>>, noted: Fact[] = []): Step | null {
  const {steps} = solveSteps(p, confirmed);
  const i = steps.findIndex((s) => s.fact.kind === 'glyph');
  if (i < 0) {
    const seen = new Set(noted.map((f) => JSON.stringify(f)));
    return steps.find((s) => !seen.has(JSON.stringify(s.fact))) ?? null;
  }
  const step = steps[i];
  if (step.technique !== 'order' && step.technique !== 'adjpos' && step.technique !== 'affixpos') return step;
  // A placement by reading: prepend the grammar it relies on (worked out earlier in this run).
  const before = steps.slice(0, i).filter((s) => s.fact.kind !== 'glyph');
  if (!before.length) return step;
  const evidence = [...new Set([...before.flatMap((s) => s.evidence), ...step.evidence])].sort((a, b) => a - b);
  return {technique: step.technique, fact: step.fact, evidence, text: [...before.map((s) => s.text), step.text].join(' ')};
}

/**
 * Why `glyph` is not `morpheme`, citing corpus evidence only. Tries, in order: the meaning appears
 * in no scene; a sentence has the glyph but not the meaning; a scene has the meaning but not the
 * glyph; a count mismatch; and finally the reasoning that pins down the true glyph or meaning.
 */
export function explainWrongGuess(p: Puzzle, glyph: GlyphId, morpheme: MorphemeKey): string {
  const ctx = analyze(p);
  if (p.lang.morphemeOf[glyph] === morpheme) return `${G(glyph)} does mean ${asMeaning(morpheme)}.`;
  const has = ctx.sents.filter((s) => s.gc.has(glyph));
  const shows = ctx.sents.filter((s) => s.mc.has(morpheme));
  const size = (s: Sent) => s.words.flat().length;
  const smallest = (xs: Sent[]) => [...xs].sort((a, b) => size(a) - size(b) || a.i - b.i)[0];
  if (!shows.length) {
    if (morpheme === 'obj' && ctx.objMarked === false) {
      const s = smallest(ctx.sents.filter((x) => x.meaning.obj));
      return `This language doesn't mark objects: ${S(s.i)} has an object, yet it has exactly one glyph for each thing its scene names, with none left over for ${M('obj')}.`;
    }
    return `None of the scenes shows ${thing(morpheme)}, so no glyph in these sentences can mean ${M(morpheme)}.`;
  }
  const lacking = has.filter((s) => !s.mc.has(morpheme));
  if (lacking.length) {
    const s = smallest(lacking);
    return `${S(s.i)} contains ${G(glyph)}, but its scene has ${noThing(morpheme)}.`;
  }
  const missing = shows.filter((s) => !s.gc.has(glyph));
  if (missing.length) {
    const s = smallest(missing);
    return `${S(s.i)} shows ${thing(morpheme)}, but ${G(glyph)} isn't in it.`;
  }
  const off = has.find((s) => s.gc.get(glyph) !== s.mc.get(morpheme));
  if (off) return `In ${S(off.i)}, ${G(glyph)} appears ${times(off.gc.get(glyph)!)}, but ${M(morpheme)} is there ${times(off.mc.get(morpheme)!)}.`;
  // Same pattern everywhere: only position tells them apart. Explain the grammar that decides it,
  // without giving away what the glyph does mean.
  const lead = `${G(glyph)} appears in exactly the sentences that show ${thing(morpheme)}, the same number of times, so only where it stands can tell.`;
  const {steps} = solveSteps(p);
  const owner = p.lang.glyphOf[morpheme];
  const ix = steps.findIndex((s) => s.fact.kind === 'glyph' && (s.fact.glyph === glyph || s.fact.glyph === owner));
  const step = steps[ix];
  if (step && (step.technique === 'order' || step.technique === 'adjpos' || step.technique === 'affixpos')) {
    const grammar = steps.slice(0, ix).filter((x) => x.fact.kind !== 'glyph');
    const where = step.evidence[step.evidence.length - 1];
    const read = grammar.length ? `${grammar.map((x) => x.text).join(' ')} Read ${S(where)} that way` : `Read ${S(where)} closely`;
    return `${lead} ${read}: ${G(glyph)} is not in the place where ${M(morpheme)} goes.`;
  }
  const where = ctx.sents.find((s) => s.gc.has(glyph));
  return `${lead} Work out the word order${where ? `, then look at ${S(where.i)}` : ''}: ${G(glyph)} is not in the place where ${M(morpheme)} goes.`;
}

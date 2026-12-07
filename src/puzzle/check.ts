/**
 * Task checking with grounded reasons. A wrong answer gets ONE reason: the first thing wrong, in a
 * fixed order (unknown glyphs, wrong words, missing words, how words are built, word order), each
 * pointing at a corpus sentence that shows the rule. Reasons never spell out the whole answer.
 */
import type {Verdict} from '../core/engine';
import {realize, sameWords} from '../core/realize';
import type {Affix, Fact, GlyphId, Meaning, MorphemeKey, Order, Puzzle, Sentence, Step, Word} from '../core/types';

const G = (g: GlyphId) => `[[g:${g}]]`;
const S = (i: number) => `[[s:${i}]]`;
const M = (k: MorphemeKey) => `[[m:${k}]]`;
const isAffix = (k: MorphemeKey): k is Affix => !k.includes(':');
const nth = (i: number) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][i] ?? `${i + 1}th`;
const ROLE = {S: 'doer', V: 'action', O: 'the one acted on'} as const;
const orderWords = (o: Order) => [...o].map((r) => ROLE[r as 'S' | 'V' | 'O']).join(', then ');
const AFFIX_NAME: Record<Affix, string> = {plural: 'plural mark', past: 'past mark', obj: 'object mark'};

/** Which corpus sentence best shows a fact: the one the reasoning used, else the first that has it. */
function evidenceFor(p: Puzzle, steps: Step[], match: (f: Fact) => boolean, fallback: (s: Sentence) => boolean): number {
  const st = steps.find((s) => match(s.fact));
  if (st?.evidence.length) return st.evidence[0];
  const i = p.corpus.findIndex(fallback);
  return i < 0 ? 0 : i;
}

const sentencesWith = (p: Puzzle, g: GlyphId) => p.corpus.flatMap((s, i) => (s.words.some((w) => w.glyphs.includes(g)) ? [i] : []));
const list = (ix: number[]) => (ix.length <= 1 ? ix.map(S).join('') : ix.slice(0, -1).map(S).join(', ') + ' and ' + S(ix[ix.length - 1]));

export function checkWrite(p: Puzzle, meaning: Meaning, answer: Word[], steps: Step[]): Verdict {
  const truth = realize(p.lang, meaning);
  if (sameWords(answer, truth)) return {ok: true};
  // Where words break follows from the glyphs and the grammar (each root is a word; marks join the
  // root they belong to), so the right glyphs in the right order are right however they are spaced.
  const flat = (ws: Word[]) => ws.flatMap((w) => w.glyphs).join(' ');
  if (flat(answer) === flat(truth)) return {ok: true};
  const {morphemeOf, glyphOf, grammar} = p.lang;
  const words = answer.filter((w) => w.glyphs.length).flatMap((w) => splitRuns(w, p.lang));
  if (!words.length) return {ok: false, reason: 'Your sentence is empty: tap glyphs into it to write the scene.'};

  // 1. Glyphs the corpus never shows (nothing proves their meaning) or that don't exist.
  for (const [wi, w] of words.entries())
    for (const g of w.glyphs) {
      if (!morphemeOf[g]) return {ok: false, reason: `The ${nth(wi)} word has a glyph that isn't part of this language.`};
      if (!p.glossary.includes(g)) return {ok: false, reason: `${G(g)} (${nth(wi)} word) appears in none of the sentences, so nothing tells us what it means. Everything this scene needs is in the corpus.`};
    }

  const count = (ws: Word[]) => {
    const c = new Map<MorphemeKey, number>();
    for (const w of ws) for (const g of w.glyphs) c.set(morphemeOf[g], (c.get(morphemeOf[g]) ?? 0) + 1);
    return c;
  };
  const want = count(truth), have = count(words);
  const wordWith = (k: MorphemeKey) => words.findIndex((w) => w.glyphs.some((g) => morphemeOf[g] === k));

  // 2. Words the scene doesn't contain.
  for (const k of have.keys()) {
    if (want.has(k)) continue;
    const g = glyphOf[k], wi = wordWith(k), where = sentencesWith(p, g);
    if (k === 'plural') return {ok: false, reason: `The ${nth(wi)} word carries ${G(g)}, the plural mark (see ${list(where.slice(0, 2))}), but this scene shows only one of each thing.`};
    if (k === 'past') return {ok: false, reason: `The ${nth(wi)} word carries ${G(g)}, the past mark (see ${list(where.slice(0, 2))}), but this scene is happening now.`};
    if (k === 'obj') return {ok: false, reason: `${G(g)} marks the one acted on, but this scene has no one being acted on.`};
    return {ok: false, reason: `${G(g)} (${nth(wi)} word) writes ${M(k)}: it appears in exactly the scenes with ${M(k)} (${list(where)}). This scene has no ${M(k)}.`};
  }
  // 3. Too many of something.
  for (const [k, n] of have) {
    if (n > want.get(k)!) {
      const g = glyphOf[k];
      return {ok: false, reason: isAffix(k) ? `${G(g)} is used more often than the scene needs: check which words should carry it.` : `${G(g)} is used ${n} times, but the scene has just one ${M(k)}.`};
    }
  }
  // 4. Missing pieces.
  for (const [k, n] of want) {
    if ((have.get(k) ?? 0) >= n) continue;
    if (k === 'plural') {
      const ex = p.corpus.findIndex((s) => s.meaning.subj.plural || !!s.meaning.obj?.plural);
      const many = meaning.subj.plural && (have.get('plural') ?? 0) === 0 ? meaning.subj.noun : meaning.obj!.noun;
      return {ok: false, reason: `The scene shows more than one ${M(`n:${many}`)}. Plural nouns carry a mark: see ${S(ex)}.`};
    }
    if (k === 'past') return {ok: false, reason: `This scene is in the past (see its marker). Past actions carry a mark in this language: see ${S(p.corpus.findIndex((s) => s.meaning.past))}.`};
    if (k === 'obj') return {ok: false, reason: `The one being acted on, ${M(`n:${meaning.obj!.noun}`)}, needs a mark in this language: see ${S(p.corpus.findIndex((s) => !!s.meaning.obj))}.`};
    return {ok: false, reason: `Something in the scene is missing: nothing in your sentence writes ${M(k)}.`};
  }

  // Same glyphs as the answer from here on: what is left is how words are built and ordered.
  const rootOf = (w: Word) => w.glyphs.filter((g) => !isAffix(morphemeOf[g]));
  // 5. One root per word.
  for (const [wi, w] of words.entries()) {
    const roots = rootOf(w);
    if (roots.length > 1) return {ok: false, reason: `The ${nth(wi)} word runs ${roots.map(G).join(' and ')} together. In this language each of them is a word of its own: see ${S(sentencesWith(p, roots[1])[0])}.`};
    if (!roots.length) {
      const a = morphemeOf[w.glyphs[0]] as Affix;
      return {ok: false, reason: `The ${nth(wi)} word is only ${w.glyphs.map(G).join('')}. The ${AFFIX_NAME[a]} is never a word by itself; it joins another word, as in ${S(sentencesWith(p, w.glyphs[0])[0])}.`};
    }
  }
  // 6. Marks on the right words, on the right side.
  const truthByRoot = new Map(truth.map((w) => [rootOf(w)[0], w]));
  for (const [wi, w] of words.entries()) {
    const root = rootOf(w)[0];
    const target = truthByRoot.get(root)!;
    const affixes = (x: Word) => x.glyphs.filter((g) => isAffix(morphemeOf[g])).sort().join(' ');
    if (affixes(w) !== affixes(target)) {
      const extra = w.glyphs.find((g) => isAffix(morphemeOf[g]) && !target.glyphs.includes(g));
      const lacking = target.glyphs.find((g) => isAffix(morphemeOf[g]) && !w.glyphs.includes(g));
      const a = morphemeOf[(extra ?? lacking)!] as Affix;
      const ex = affixExample(p, a);
      const belongs = a === 'past' ? 'the action word' : a === 'obj' ? `the word for the one acted on` : `the word for what there is more than one of`;
      return {ok: false, reason: `The ${AFFIX_NAME[a]} ${G(glyphOf[a])} is on the wrong word${extra ? ` (the ${nth(wi)})` : ''}: it belongs on ${belongs}. See ${S(ex)}.`};
    }
    if (w.glyphs.join(' ') !== target.glyphs.join(' ')) {
      const a = morphemeOf[w.glyphs.find((g, i) => g !== target.glyphs[i] && isAffix(morphemeOf[g])) ?? w.glyphs.find((g) => isAffix(morphemeOf[g]))!] as Affix;
      const pos = a === 'obj' ? grammar.obj : grammar[a as 'plural' | 'past'];
      const ex = evidenceFor(p, steps, (f) => f.kind === 'affixPos' && f.affix === a, (s) => s.words.some((x) => x.glyphs.includes(glyphOf[a])));
      const both = w.glyphs.filter((g) => isAffix(morphemeOf[g])).length > 1;
      if (both && truthAffixSidesOk(w, target, morphemeOf)) {
        return {ok: false, reason: `Both marks are right, but their order isn't: the object mark sits outside the plural mark. See ${S(p.corpus.findIndex((s) => !!s.meaning.obj?.plural))}.`};
      }
      return {ok: false, reason: `In this language the ${AFFIX_NAME[a]} goes ${pos === 'prefix' ? 'before' : 'after'} the word it marks, as in ${S(ex)}.`};
    }
  }
  // 7. Word order: first adjectives beside their noun, then the order of doer, action and object.
  const pos = new Map(words.map((w, i) => [rootOf(w)[0], i]));
  for (const np of [meaning.subj, meaning.obj]) {
    if (!np?.adj) continue;
    const a = pos.get(glyphOf[`a:${np.adj}`])!, n = pos.get(glyphOf[`n:${np.noun}`])!;
    if (a !== n + (grammar.adjAfter ? 1 : -1)) {
      const ex = evidenceFor(p, steps, (f) => f.kind === 'adjAfter', (s) => !!(s.meaning.subj.adj || s.meaning.obj?.adj));
      return {ok: false, reason: `An adjective stands right ${grammar.adjAfter ? 'after' : 'before'} its noun in this language: see ${S(ex)}.`};
    }
  }
  const ex = evidenceFor(p, steps, (f) => f.kind === 'order', (s) => !!s.meaning.obj);
  return {ok: false, reason: `All the right words, but not in the right order. Sentences here run ${orderWords(grammar.order as Order)}: see ${S(ex)}.`};
}

/** Each mark individually on the correct side of the root (so only their nesting is wrong). */
function truthAffixSidesOk(w: Word, target: Word, morphemeOf: Record<GlyphId, MorphemeKey>): boolean {
  const side = (x: Word) => {
    const r = x.glyphs.findIndex((g) => !isAffix(morphemeOf[g]));
    return x.glyphs.map((g, i) => (i < r ? `${g}<` : i > r ? `${g}>` : '')).filter(Boolean).sort().join(' ');
  };
  return side(w) === side(target);
}

function affixExample(p: Puzzle, a: Affix): number {
  const i = p.corpus.findIndex((s) => (a === 'past' ? s.meaning.past : a === 'obj' ? !!s.meaning.obj : s.meaning.subj.plural || !!s.meaning.obj?.plural));
  return i < 0 ? 0 : i;
}

export function checkRead(p: Puzzle, choices: Meaning[], answerIx: number, picked: number, steps: Step[]): Verdict {
  if (picked === answerIx) return {ok: true};
  const want = choices[answerIx], got = choices[picked];
  if (!got) return {ok: false, reason: 'Pick one of the scenes.'};
  const {glyphOf} = p.lang;
  const seen = (k: MorphemeKey) => {
    const i = p.corpus.findIndex((s) => s.words.some((w) => w.glyphs.includes(glyphOf[k])));
    return i < 0 ? '' : ` (it appears in ${S(i)})`;
  };
  // A word in the chosen scene that the inscription doesn't write.
  const roots = (m: Meaning): MorphemeKey[] => [`n:${m.subj.noun}`, `v:${m.verb}`, ...(m.obj ? [`n:${m.obj.noun}` as const] : []), ...([m.subj.adj, m.obj?.adj].filter(Boolean).map((a) => `a:${a}`) as MorphemeKey[])];
  const missing = roots(got).find((k) => !roots(want).includes(k));
  if (missing) return {ok: false, reason: `That scene has ${M(missing)}, but the inscription doesn't contain the glyph for it${seen(missing)}.`};
  if (got.subj.noun !== want.subj.noun) {
    const ex = evidenceFor(p, steps, (f) => f.kind === 'order', (s) => !!s.meaning.obj);
    return {ok: false, reason: `The right things, but who is doing what? Check the word order against ${S(ex)}.`};
  }
  if (got.subj.plural !== want.subj.plural || !!got.obj?.plural !== !!want.obj?.plural) {
    const n = got.subj.plural !== want.subj.plural ? want.subj.noun : want.obj!.noun;
    const many = got.subj.plural !== want.subj.plural ? want.subj.plural : !!want.obj?.plural;
    return {ok: false, reason: `Look at the word for ${M(`n:${n}`)}: it ${many ? 'carries the' : 'has no'} plural mark${seen('plural')}.`};
  }
  if (got.past !== want.past) return {ok: false, reason: `Look at the action word: it ${want.past ? 'carries the' : 'has no'} past mark${seen('past')}.`};
  return {ok: false, reason: 'Not that one: compare the inscription with the corpus word by word.'};
}

/**
 * A typed word holding several roots is split the way the language would write it, so spacing
 * alone is never the reason an answer is refused: prefix marks wait for the next root, suffix
 * marks join the root before them (or, with none before, the next one).
 */
function splitRuns(w: Word, lang: Puzzle['lang']): Word[] {
  const {morphemeOf, grammar} = lang;
  const roots = w.glyphs.filter((g) => !isAffix(morphemeOf[g]));
  if (roots.length <= 1) return [w];
  const side = (a: Affix) => (a === 'obj' ? grammar.obj ?? 'suffix' : grammar[a]);
  const out: Word[] = [];
  let pending: GlyphId[] = [];
  for (const g of w.glyphs) {
    const k = morphemeOf[g];
    if (!isAffix(k)) {
      out.push({glyphs: [...pending, g]});
      pending = [];
    } else if (side(k as Affix) === 'suffix' && out.length && !pending.length) out[out.length - 1].glyphs.push(g);
    else pending.push(g);
  }
  if (pending.length) {
    if (out.length) out[out.length - 1].glyphs.push(...pending);
    else out.push({glyphs: pending});
  }
  return out;
}

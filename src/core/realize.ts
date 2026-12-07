import type {Affix, AffixPos, Grammar, Language, Meaning, MorphemeKey, NP, Order, Word} from './types';

/** The morphemes a meaning contains, each once. 'obj' only counts if the grammar marks objects. */
export const morphemesOf = (m: Meaning, g?: Grammar): MorphemeKey[] => {
  const out = new Set<MorphemeKey>();
  const np = (p: NP, isObj: boolean) => {
    out.add(`n:${p.noun}`);
    if (p.plural) out.add('plural');
    if (p.adj) out.add(`a:${p.adj}`);
    if (isObj && (!g || g.obj)) out.add('obj');
  };
  np(m.subj, false);
  out.add(`v:${m.verb}`);
  if (m.obj) np(m.obj, true);
  if (m.past) out.add('past');
  return [...out];
};

/** Morpheme sequence of each word, before glyphs are substituted. Exported for the puzzle engine. */
export const realizeMorphemes = (g: Grammar, m: Meaning, useObjMarker = true): MorphemeKey[][] => {
  const wrap = (root: MorphemeKey, affix: Affix, pos: AffixPos, on: boolean, inner: MorphemeKey[] = [root]) =>
    !on ? inner : pos === 'prefix' ? [affix as MorphemeKey, ...inner] : [...inner, affix as MorphemeKey];
  const npWords = (p: NP, isObj: boolean): MorphemeKey[][] => {
    const root: MorphemeKey = `n:${p.noun}`;
    let noun = wrap(root, 'plural', g.plural, p.plural);
    if (isObj && g.obj && useObjMarker) noun = wrap(root, 'obj', g.obj, true, noun);
    if (!p.adj) return [noun];
    const adj: MorphemeKey[] = [`a:${p.adj}`];
    return g.adjAfter ? [noun, adj] : [adj, noun];
  };
  const verb = wrap(`v:${m.verb}`, 'past', g.past, m.past);
  const parts: Record<'S' | 'V' | 'O', MorphemeKey[][]> = {S: npWords(m.subj, false), V: [verb], O: m.obj ? npWords(m.obj, true) : []};
  return [...orderOf(g.order, !!m.obj)].flatMap((r) => parts[r as 'S' | 'V' | 'O']);
};

/** The constituent order actually used: intransitive sentences drop O and keep S and V's relative order. */
export const orderOf = (o: Order, transitive: boolean) => (transitive ? o : o.replace('O', ''));

/** Write a meaning in a language. Deterministic: the same meaning is always written the same way. */
export const realize = (lang: Language, m: Meaning): Word[] =>
  realizeMorphemes(lang.grammar, m).map((w) => ({glyphs: w.map((k) => lang.glyphOf[k])}));

export const sameMeaning = (a: Meaning, b: Meaning) => JSON.stringify(normal(a)) === JSON.stringify(normal(b));
const normalNP = (p: NP) => ({noun: p.noun, plural: p.plural, adj: p.adj ?? null});
const normal = (m: Meaning) => ({s: normalNP(m.subj), v: m.verb, o: m.obj ? normalNP(m.obj) : null, p: m.past});

export const sameWords = (a: Word[], b: Word[]) => a.length === b.length && a.every((w, i) => w.glyphs.join(' ') === b[i].glyphs.join(' '));

/** English gloss, e.g. "two big birds chased the fish" — for captions, hints and screen readers. */
export const english = (m: Meaning): string => {
  const np = (p: NP, the = true) => {
    const name = p.plural ? plural(p.noun) : p.noun;
    return `${p.plural ? 'the' : the ? 'the' : 'a'} ${p.adj ? p.adj + ' ' : ''}${name}`;
  };
  const verb = m.past ? PAST[m.verb] : m.subj.plural ? m.verb : PRESENT3[m.verb];
  return `${np(m.subj)} ${verb}${m.obj ? ' ' + np(m.obj) : ''}`;
};
const plural = (n: string) => (n === 'fish' ? 'fishes' : n === 'child' ? 'children' : n === 'woman' ? 'women' : n === 'house' ? 'houses' : n + 's');
const PAST: Record<string, string> = {see: 'saw', eat: 'ate', chase: 'chased', carry: 'carried', sleep: 'slept', sing: 'sang'};
const PRESENT3: Record<string, string> = {see: 'sees', eat: 'eats', chase: 'chases', carry: 'carries', sleep: 'sleeps', sing: 'sings'};

/** Gloss of a single morpheme for the glossary: "bird", "see", "big", "(plural)". */
export const gloss = (k: MorphemeKey) => (k.includes(':') ? k.split(':')[1] : `(${k === 'obj' ? 'object' : k})`);

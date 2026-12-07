/**
 * Grammar: random but typologically plausible.
 *
 * Basic word order follows the real-world distribution (WALS feature 81A, Dryer: of languages with
 * a dominant order, SOV ~47%, SVO ~41%, VSO ~8%, VOS ~2%, OVS ~1%, OSV <1%). The rare orders are
 * boosted a little so a daily player meets them now and then, but they stay rare.
 *
 * Affix positions lean the way real languages do, and correlate with word order:
 *  - suffixes dominate overall (WALS 26A), most strongly in verb-final (OV) languages;
 *  - case (object) marking is almost always a suffix (WALS 51A: 452 suffixing vs 38 prefixing);
 *  - verb-initial languages are the most prefix-friendly.
 * Adjectives follow the noun more often than not (WALS 87A: N-Adj 879 vs Adj-N 373), a little
 * less so in OV languages.
 */
import type {Rng} from '../core/rng';
import type {AffixPos, Grammar, Order} from '../core/types';
import {weighted} from './util';

/** Relative weights of basic word orders (sum 100, read as percent). */
export const ORDER_WEIGHTS: Readonly<Record<Order, number>> = {SOV: 40, SVO: 35, VSO: 12, VOS: 6, OVS: 4, OSV: 3};

type Family = 'OV' | 'SVO' | 'V1';
const familyOf = (o: Order): Family => (o === 'VSO' || o === 'VOS' ? 'V1' : o === 'SVO' ? 'SVO' : 'OV');

/** Probability that each affix is a suffix, and that adjectives follow the noun, by order family. */
export const SUFFIX_P: Readonly<Record<Family, {plural: number; past: number; obj: number; adjAfter: number}>> = {
  OV: {plural: 0.8, past: 0.9, obj: 0.92, adjAfter: 0.6},
  SVO: {plural: 0.65, past: 0.7, obj: 0.8, adjAfter: 0.75},
  V1: {plural: 0.45, past: 0.5, obj: 0.65, adjAfter: 0.75},
};

export type GrammarConstraints = {order?: Order; obj?: boolean};

/**
 * Draw a grammar. `order` forces the word order. `obj: false` removes object marking; otherwise
 * (true or omitted) objects are marked, matching the fixture's contract: the puzzle tiers decide
 * whether object marking appears in sentences.
 * The same number of random draws is made whatever the constraints, so constrained and
 * unconstrained languages from one seed differ only where they must.
 */
export function generateGrammar(rng: Rng, c: GrammarConstraints = {}): Grammar {
  const drawn = weighted(rng, Object.entries(ORDER_WEIGHTS) as [Order, number][]);
  const order = c.order ?? drawn;
  const p = SUFFIX_P[familyOf(order)];
  const pos = (suffixP: number): AffixPos => (rng.chance(suffixP) ? 'suffix' : 'prefix');
  const adjAfter = rng.chance(p.adjAfter);
  const plural = pos(p.plural);
  const past = pos(p.past);
  const obj = pos(p.obj);
  return {order, adjAfter, plural, past, obj: c.obj === false ? null : obj};
}

/** One-line English description, e.g. "SOV; adjective after noun; plural -suffix; ...". */
export const describeGrammar = (g: Grammar): string =>
  [
    g.order,
    `adjective ${g.adjAfter ? 'after' : 'before'} noun`,
    `plural ${g.plural}`,
    `past ${g.past}`,
    g.obj ? `object ${g.obj}` : 'no object marking',
  ].join('; ');

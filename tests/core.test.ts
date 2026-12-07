import {describe, expect, it} from 'vitest';
import {english, morphemesOf, realizeMorphemes, sameMeaning} from '../src/core/realize';
import {Rng} from '../src/core/rng';
import type {Grammar, Meaning} from '../src/core/types';

const g = (o: Partial<Grammar> = {}): Grammar => ({order: 'SVO', adjAfter: false, plural: 'suffix', past: 'prefix', obj: null, ...o});
const m: Meaning = {subj: {noun: 'bird', plural: true, adj: 'big'}, verb: 'chase', obj: {noun: 'fish', plural: false}, past: true};

describe('realize', () => {
  it('orders constituents and places affixes', () => {
    expect(realizeMorphemes(g(), m)).toEqual([['a:big'], ['n:bird', 'plural'], ['past', 'v:chase'], ['n:fish']]);
    expect(realizeMorphemes(g({order: 'OSV', adjAfter: true, obj: 'suffix'}), m)).toEqual([['n:fish', 'obj'], ['n:bird', 'plural'], ['a:big'], ['past', 'v:chase']]);
  });
  it('drops the object for intransitive verbs, keeping S/V order', () => {
    const sleep: Meaning = {subj: {noun: 'cat', plural: false}, verb: 'sleep', past: false};
    expect(realizeMorphemes(g({order: 'VOS'}), sleep)).toEqual([['v:sleep'], ['n:cat']]);
    expect(realizeMorphemes(g({order: 'OSV'}), sleep)).toEqual([['n:cat'], ['v:sleep']]);
  });
  it('plural sits inside the object marker', () => {
    const mm: Meaning = {subj: {noun: 'cat', plural: false}, verb: 'see', obj: {noun: 'bird', plural: true}, past: false};
    expect(realizeMorphemes(g({obj: 'prefix', plural: 'prefix'}), mm)[2]).toEqual(['obj', 'plural', 'n:bird']);
  });
  it('lists morphemes and glosses in English', () => {
    expect(morphemesOf(m).sort()).toEqual(['a:big', 'n:bird', 'n:fish', 'obj', 'past', 'plural', 'v:chase'].sort());
    expect(english(m)).toBe('the big birds chased the fish');
    expect(sameMeaning(m, JSON.parse(JSON.stringify(m)))).toBe(true);
  });
  it('rng is deterministic', () => {
    const a = new Rng(42), b = new Rng(42);
    expect([a.next(), a.int(0, 9)]).toEqual([b.next(), b.int(0, 9)]);
  });
});

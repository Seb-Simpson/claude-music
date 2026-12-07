/**
 * First contact: three hand-authored puzzles that teach by play, one new idea each
 * (introduce → develop). Their scenes are fixed here, not searched at runtime, so they stay the
 * same whichever language generator is plugged in; only the script and sounds change.
 *  1. Tier 1, three sentences: a glyph is whatever its sentences share; then write a sentence.
 *     The order is English-like (doer, action, object), so the only new idea is deciphering.
 *  2. Tier 2: the verb comes last. Same skills, one twist.
 *  3. Tier 3: plurals, introduced by a minimal pair ("the bird eats the fish" / "the birds eat the
 *     fish"); still verb-last, so nothing else changes.
 * The scenes were chosen from a seed search for gentle traces (co-occurrence and lone-glyph steps
 * only) and lively verbs, then ordered by hand.
 */
import type {LanguageFactory} from '../core/engine';
import type {Meaning, Noun, Order, Puzzle, Verb} from '../core/types';
import {languageFor, puzzleFromScenes, type Tier} from './generate';

const S = (subj: Noun, verb: Verb, obj?: Noun, o: {sp?: boolean; op?: boolean} = {}): Meaning => ({
  subj: {noun: subj, plural: !!o.sp},
  verb,
  ...(obj ? {obj: {noun: obj, plural: !!o.op}} : {}),
  past: false,
});

type Lesson = {tier: Tier; seed: number; order: Order; scenes: Meaning[]; task: Meaning};

export const LESSONS: Record<1 | 2 | 3, Lesson> = {
  1: {
    tier: 1,
    seed: 168,
    order: 'SVO',
    scenes: [S('child', 'sing'), S('dog', 'chase', 'child'), S('bear', 'chase', 'child')],
    task: S('child', 'chase', 'dog'),
  },
  2: {
    tier: 2,
    seed: 2312,
    order: 'SOV',
    scenes: [S('frog', 'sing'), S('dog', 'chase', 'cat'), S('dog', 'chase', 'bird'), S('cat', 'eat', 'bird')],
    task: S('cat', 'chase', 'frog'),
  },
  3: {
    tier: 3,
    seed: 841,
    order: 'SOV',
    scenes: [S('bird', 'eat', 'fish'), S('bird', 'eat', 'fish', {sp: true}), S('woman', 'carry', 'fish'), S('woman', 'sing', undefined, {sp: true})],
    task: S('woman', 'eat', 'fish', {sp: true}),
  },
};

export function tutorialPuzzle(n: 1 | 2 | 3, makeLanguage: LanguageFactory): Puzzle {
  const l = LESSONS[n];
  // A language generator may ignore a seed's grammar on rare seeds; try a few nearby seeds.
  for (let k = 0; k < 20; k++) {
    const lang = languageFor(l.seed + k * 7919, l.tier, makeLanguage, l.order);
    const p = puzzleFromScenes(`tutorial-${n}`, l.seed, l.tier, lang, l.scenes, [{kind: 'write', meaning: l.task}]);
    if (p) return p;
  }
  throw new Error(`Tutorial ${n} is not sound with this language generator`);
}

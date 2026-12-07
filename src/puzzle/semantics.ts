/**
 * Who does what to whom. Every generated scene comes from this table, so scenes are sensible and,
 * ideally, a little charming: cats chase birds, horses eat flowers, children carry eggs, frogs sing.
 * Only animate nouns are subjects; inanimate nouns (tree, boat, house, star, ...) are only seen,
 * eaten or carried. No scene has the same noun twice ("the cat sees the cat").
 */
import {ANIMATE, type Meaning, type Noun, NOUNS, type Verb} from '../core/types';

type Transitive = 'see' | 'eat' | 'chase' | 'carry';
type Intransitive = 'sleep' | 'sing';

/** Transitive verbs: subject → the objects it sensibly takes. A subject not listed can't do it. */
const OBJECTS: Record<Transitive, Partial<Record<Noun, readonly Noun[]>>> = {
  // Anyone can look at anything (fish see stars; bears see boats).
  see: Object.fromEntries(ANIMATE.map((s) => [s, NOUNS.filter((o) => o !== s)])),
  eat: {
    bird: ['fish', 'apple'],
    cat: ['fish', 'bird'],
    dog: ['apple', 'egg'],
    horse: ['flower', 'apple'],
    snake: ['egg', 'frog', 'bird'],
    child: ['apple', 'egg', 'fish'],
    woman: ['apple', 'egg', 'fish'],
    bear: ['fish', 'apple', 'egg'],
  },
  chase: {
    bird: ['fish'],
    cat: ['bird', 'fish', 'frog'],
    dog: ['cat', 'bird', 'horse', 'child', 'frog'],
    horse: ['dog'],
    snake: ['frog', 'bird'],
    child: ['dog', 'cat', 'bird', 'frog', 'horse'],
    woman: ['dog', 'child', 'horse', 'cat'],
    bear: ['fish', 'child', 'dog', 'woman'],
  },
  carry: {
    bird: ['flower'],
    dog: ['stone', 'apple'],
    horse: ['woman', 'child', 'stone', 'apple'],
    child: ['egg', 'stone', 'flower', 'apple', 'fish'],
    woman: ['child', 'egg', 'stone', 'apple', 'flower', 'fish'],
    bear: ['fish', 'stone'],
  },
};

/** Intransitive verbs: who sensibly does them. */
const DOERS: Record<Intransitive, readonly Noun[]> = {
  sleep: ANIMATE,
  sing: ['bird', 'child', 'woman', 'frog'],
};

export const isIntransitive = (v: Verb): v is Intransitive => v === 'sleep' || v === 'sing';

/** Objects a subject can take with a transitive verb (empty if the subject can't do it). */
export const objectsFor = (verb: Verb, subj: Noun): readonly Noun[] => (isIntransitive(verb) ? [] : (OBJECTS[verb][subj] ?? []));

/** Can this subject do this verb at all? */
export const canDo = (verb: Verb, subj: Noun): boolean => (isIntransitive(verb) ? DOERS[verb].includes(subj) : objectsFor(verb, subj).length > 0);

/** Is this a scene the game would draw? (Adjectives, plurals and tense never make a scene absurd.) */
export const sensible = (m: Meaning): boolean => {
  if (isIntransitive(m.verb)) return !m.obj && DOERS[m.verb].includes(m.subj.noun);
  return !!m.obj && m.obj.noun !== m.subj.noun && objectsFor(m.verb, m.subj.noun).includes(m.obj.noun);
};

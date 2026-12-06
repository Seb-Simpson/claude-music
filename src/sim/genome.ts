import {BRAIN_SIZE, mutateBrain, randomBrain} from './brain';
import type {Rng} from './rng';

/** Heritable traits. Everything a creature is, apart from its experience, is in here. */
export type Genome = {
  size: number; // body radius, 5–16
  sense: number; // how far it can perceive, 70–230
  diet: number; // 0 = grazes plankton, 1 = hunts other creatures
  hue: number; // body colour, 0–1 around the wheel
  fertility: number; // fraction of max energy at which it splits, 0.5–0.92
  mutation: number; // its own mutation rate, 0.01–0.2 (evolves too)
  brain: Float32Array;
};

export const LIMITS = {
  size: [5, 16],
  sense: [70, 230],
  diet: [0, 1],
  fertility: [0.5, 0.92],
  mutation: [0.01, 0.2],
} as const;

const clamp = (x: number, [a, b]: readonly [number, number]) => Math.max(a, Math.min(b, x));
const wrap01 = (x: number) => x - Math.floor(x);

export const randomGenome = (rng: Rng, diet?: number): Genome => ({
  size: rng.range(6, 11),
  sense: rng.range(90, 170),
  diet: diet ?? rng.range(0, 0.25),
  hue: rng.next(),
  fertility: rng.range(0.6, 0.8),
  mutation: rng.range(0.04, 0.1),
  brain: randomBrain(rng),
});

export const mutateGenome = (g: Genome, rng: Rng): Genome => {
  const m = g.mutation;
  const nudge = (x: number, span: number) => (rng.next() < 0.5 ? x + rng.gauss() * span * m * 1.5 : x);
  return {
    size: clamp(nudge(g.size, 11), LIMITS.size),
    sense: clamp(nudge(g.sense, 160), LIMITS.sense),
    diet: clamp(nudge(g.diet, 1.2), LIMITS.diet),
    hue: wrap01(nudge(g.hue, 0.6)),
    fertility: clamp(nudge(g.fertility, 0.4), LIMITS.fertility),
    mutation: clamp(nudge(m, 0.12), LIMITS.mutation),
    brain: mutateBrain(g.brain, rng, m),
  };
};

/** How different two genomes are: traits (normalised) plus brain wiring. ~0 for twins, >1 for strangers. */
export const genomeDistance = (a: Genome, b: Genome) => {
  const dh = Math.abs(a.hue - b.hue);
  const traits =
    Math.abs(a.size - b.size) / 11 +
    Math.abs(a.sense - b.sense) / 160 +
    Math.abs(a.diet - b.diet) * 2 +
    Math.min(dh, 1 - dh) * 1.5;
  let sq = 0;
  for (let i = 0; i < BRAIN_SIZE; i++) sq += (a.brain[i] - b.brain[i]) ** 2;
  return traits + Math.sqrt(sq / BRAIN_SIZE) * 1.2;
};

export type GenomeJson = Omit<Genome, 'brain'> & {brain: number[]};
export const toJson = (g: Genome): GenomeJson => ({
  ...g,
  brain: Array.from(g.brain, (x) => Math.round(x * 1000) / 1000),
});
export const fromJson = (j: GenomeJson): Genome => ({...j, brain: Float32Array.from(j.brain)});

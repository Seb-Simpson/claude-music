import type {Rng} from './rng';

/**
 * A creature's brain: a small fully connected network, 18 → 12 (tanh) → 6.
 * Two outputs are fed back as inputs on the next tick, giving it a short memory.
 * The weights are the genes: they are inherited and mutated, never trained.
 */
export const INPUTS = [
  'food ←→', 'food ↑↓', 'food near',
  'prey ←→', 'prey ↑↓', 'prey near',
  'threat ←→', 'threat ↑↓', 'threat near',
  'kin ←→', 'kin ↑↓', 'kin near',
  'energy', 'speed', 'memory A', 'memory B', 'plankton', 'pulse',
] as const;
export const OUTPUTS = ['thrust', 'turn', 'memory A', 'memory B', 'glow', 'bite'] as const;
export const IN = INPUTS.length;
export const HID = 12;
export const OUT = OUTPUTS.length;
export const BRAIN_SIZE = (IN + 1) * HID + (HID + 1) * OUT;

export const randomBrain = (rng: Rng): Float32Array => {
  const g = new Float32Array(BRAIN_SIZE);
  // Xavier-style scale keeps early activations in tanh's useful range.
  for (let i = 0; i < (IN + 1) * HID; i++) g[i] = rng.gauss() * Math.sqrt(1 / IN);
  for (let i = (IN + 1) * HID; i < BRAIN_SIZE; i++) g[i] = rng.gauss() * Math.sqrt(1 / HID);
  return g;
};

/** Forward pass. Writes hidden and output activations (all tanh, so in [-1, 1]). */
export const think = (g: Float32Array, input: Float32Array, hidden: Float32Array, output: Float32Array) => {
  let w = 0;
  for (let h = 0; h < HID; h++) {
    let sum = g[w++]; // bias
    for (let i = 0; i < IN; i++) sum += g[w++] * input[i];
    hidden[h] = Math.tanh(sum);
  }
  for (let o = 0; o < OUT; o++) {
    let sum = g[w++];
    for (let h = 0; h < HID; h++) sum += g[w++] * hidden[h];
    output[o] = Math.tanh(sum);
  }
};

/** Copy with each weight perturbed with probability `rate`; rarely, a weight is replaced outright. */
export const mutateBrain = (g: Float32Array, rng: Rng, rate: number): Float32Array => {
  const out = new Float32Array(g);
  for (let i = 0; i < out.length; i++) {
    if (rng.next() < rate) {
      out[i] = rng.next() < 0.08 ? rng.gauss() * 0.6 : out[i] + rng.gauss() * 0.25;
      out[i] = Math.max(-4, Math.min(4, out[i]));
    }
  }
  return out;
};

/** Index of the weight from input i (or bias when i === IN) to hidden h. */
export const w1 = (i: number, h: number) => h * (IN + 1) + 1 + (i === IN ? -1 : i);
/** Index of the weight from hidden h (or bias when h === HID) to output o. */
export const w2 = (h: number, o: number) => (IN + 1) * HID + o * (HID + 1) + 1 + (h === HID ? -1 : h);

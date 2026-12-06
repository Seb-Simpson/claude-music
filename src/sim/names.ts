import type {Genome} from './genome';
import type {Rng} from './rng';

const ROOTS = ['Lum', 'Noct', 'Phos', 'Abyss', 'Cyan', 'Thal', 'Ner', 'Cten', 'Siph', 'Hal', 'Bathy', 'Lyc', 'Aure', 'Vel', 'Pelag', 'Scot', 'Gael', 'Orph'];
const ENDS = ['aria', 'ella', 'ops', 'ida', 'ix', 'ion', 'ura', 'ina', 'eus', 'ara', 'yx', 'ostra'];

/** A binomial name whose second word describes what the species is actually like. */
export const speciesName = (g: Genome, rng: Rng) => {
  const genus = rng.pick(ROOTS) + rng.pick(ENDS);
  const words: string[] = [];
  if (g.diet > 0.65) words.push('vorax', 'rapax', 'lupina');
  else if (g.diet > 0.4) words.push('ambigua', 'varia');
  else words.push('placida', 'pascens', 'mitis');
  if (g.size > 12) words.push('magna', 'gigas');
  if (g.size < 7) words.push('minima', 'pusilla');
  if (g.sense > 180) words.push('vigilans', 'oculata');
  if (g.mutation > 0.12) words.push('mutabilis');
  return `${genus} ${rng.pick(words)}`;
};

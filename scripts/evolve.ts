/**
 * Pre-evolves the starting lineages that visitors first meet, so the ocean opens
 * with creatures that already know how to graze, hunt and flee. Runs the same
 * simulation headless, then picks the most successful individual from each of
 * the most successful species (always keeping at least two hunters).
 *
 *   npm run evolve            → src/sim/starters.json
 */
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {toJson} from '../src/sim/genome';
import {type Creature, World} from '../src/sim/world';

const MINUTES = Number(process.env.MINUTES ?? 25);
const SEEDS = [3, 17, 29];
const picks: Creature[] = [];

for (const seed of SEEDS) {
  const w = new World({width: 1000, height: 1600, seed, initial: 70});
  for (let i = 0; i < MINUTES * 60 * 30; i++) {
    w.step();
    w.events.length = 0;
  }
  const fitness = (c: Creature) => c.children * 3 + c.kills * 2 + c.age / 20 + c.energy / c.maxEnergy;
  const bySpecies = new Map<number, Creature[]>();
  for (const c of w.creatures) bySpecies.set(c.speciesId, [...(bySpecies.get(c.speciesId) ?? []), c]);
  const ranked = [...bySpecies.values()].sort((a, b) => b.length - a.length).slice(0, 3);
  for (const group of ranked) picks.push(group.sort((a, b) => fitness(b) - fitness(a))[0]);
  const hunters = w.creatures.filter((c) => c.genome.diet > 0.55).sort((a, b) => fitness(b) - fitness(a));
  if (hunters[0]) picks.push(hunters[0]);
  console.log(
    `seed ${seed}: ${w.creatures.length} alive, generation ${w.stats.maxGeneration}, ` +
      `${w.stats.kills} kills, ${[...w.species.values()].filter((s) => s.count > 0).length} species, ${hunters.length} hunters`,
  );
}

const out = fileURLToPath(new URL('../src/sim/starters.json', import.meta.url));
writeFileSync(out, JSON.stringify(picks.map((c) => toJson(c.genome))));
console.log(`wrote ${picks.length} starter genomes (${picks.filter((c) => c.genome.diet > 0.55).length} hunters) → ${out}`);

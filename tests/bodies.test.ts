import {describe, expect, it} from 'vitest';
import {Bodies, SPINE} from '../src/render/bodies';
import {fromJson, type GenomeJson} from '../src/sim/genome';
import starters from '../src/sim/starters.json';
import {World} from '../src/sim/world';

const run = (seconds: number) => {
  const world = new World({width: 1200, height: 900, seed: 5, initial: 60, starters: (starters as GenomeJson[]).map(fromJson)});
  const bodies = new Bodies();
  const cam = {x: 600, y: 450, viewW: 1200, viewH: 900};
  let t = 0;
  for (let i = 0; i < seconds * 30; i++) {
    world.step();
    t += 1 / 30;
    bodies.update(world, 1, t, 1 / 30, -1, cam);
  }
  return {world, bodies};
};

describe('render bodies', () => {
  it('keeps every spine segment at its length, and hunters stay long even while circling', () => {
    const {world, bodies} = run(10);
    const fish = world.creatures.filter((c) => c.genome.diet >= 0.45);
    expect(fish.length).toBeGreaterThan(0);
    // Newborns are still unfurling (their segments grow), so check the grown.
    for (const c of world.creatures.filter((c) => c.age > 1.5)) {
      const b = bodies.get(c.id)!;
      for (let i = 1; i < SPINE; i++) {
        const l = Math.hypot(b.chain[i * 2] - b.chain[i * 2 - 2], b.chain[i * 2 + 1] - b.chain[i * 2 - 1]);
        expect(l).toBeCloseTo(b.seg, 3);
      }
    }
    for (const c of fish.filter((c) => c.age > 1.5)) {
      const b = bodies.get(c.id)!;
      const span = Math.hypot(b.chain[(SPINE - 1) * 2] - b.chain[0], b.chain[(SPINE - 1) * 2 + 1] - b.chain[1]);
      expect(span).toBeGreaterThan(b.seg * (SPINE - 1) * 0.7);
    }
  });

  it('packs instances for every visible body and lets the dead fade out', () => {
    const {world, bodies} = run(3);
    expect(bodies.headCount).toBeGreaterThanOrEqual(world.creatures.length); // plus any fading ghosts
    expect(bodies.segCount).toBeGreaterThan(world.creatures.length * 8);
    for (let i = 0; i < bodies.segCount * 16; i++) expect(Number.isFinite(bodies.segs[i])).toBe(true);
    // Remove everyone: bodies linger as ghosts, then are gone.
    const ids = world.creatures.map((c) => c.id);
    world.creatures.length = 0;
    const cam = {x: 600, y: 450, viewW: 1200, viewH: 900};
    bodies.update(world, 1, 10, 1 / 30, -1, cam);
    expect(bodies.get(ids[0])).toBeDefined();
    bodies.update(world, 1, 14, 1 / 30, -1, cam);
    expect(bodies.get(ids[0])).toBeUndefined();
  });
});

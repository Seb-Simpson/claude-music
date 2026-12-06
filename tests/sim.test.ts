import {describe, expect, it} from 'vitest';
import {BRAIN_SIZE, HID, IN, OUT, mutateBrain, randomBrain, think, w1, w2} from '../src/sim/brain';
import {Flow} from '../src/sim/flow';
import {genomeDistance, mutateGenome, randomGenome} from '../src/sim/genome';
import {Grid} from '../src/sim/grid';
import {Rng} from '../src/sim/rng';
import {World, canEat, type Creature} from '../src/sim/world';

const quietWorld = () => new World({width: 800, height: 800, seed: 5, initial: 0, minCreatures: 0, foodRate: 0, maxFood: 400});
const clearFood = (w: World) => (w.food.count = 0);
/** A brain that does nothing but whatever we wire into one output. */
const wired = (out: number, bias: number) => {
  const g = new Float32Array(BRAIN_SIZE);
  g[w2(HID, out)] = bias;
  return g;
};

describe('rng', () => {
  it('is deterministic and in range', () => {
    const a = new Rng(42), b = new Rng(42);
    const xs = Array.from({length: 1000}, () => a.next());
    expect(xs).toEqual(Array.from({length: 1000}, () => b.next()));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
  });
});

describe('brain', () => {
  it('routes a signal through the weights it names', () => {
    const g = new Float32Array(BRAIN_SIZE);
    g[w1(0, 0)] = 3; // input 0 → hidden 0
    g[w2(0, 1)] = 3; // hidden 0 → output 1
    const input = new Float32Array(IN), hidden = new Float32Array(HID), out = new Float32Array(OUT);
    input[0] = 1;
    think(g, input, hidden, out);
    expect(out[1]).toBeGreaterThan(0.95);
    expect(out[0]).toBe(0);
  });

  it('outputs stay in [-1, 1] for any weights', () => {
    const rng = new Rng(1);
    const input = new Float32Array(IN).map(() => rng.range(-1, 1));
    const hidden = new Float32Array(HID), out = new Float32Array(OUT);
    for (let k = 0; k < 50; k++) {
      think(randomBrain(rng).map((x) => x * 20), input, hidden, out);
      for (const v of out) expect(Math.abs(v)).toBeLessThanOrEqual(1);
    }
  });

  it('mutation changes some weights and copies the rest', () => {
    const rng = new Rng(2);
    const g = randomBrain(rng);
    expect(mutateBrain(g, rng, 0)).toEqual(g);
    const m = mutateBrain(g, rng, 0.1);
    const changed = m.filter((x, i) => x !== g[i]).length;
    expect(changed).toBeGreaterThan(BRAIN_SIZE * 0.03);
    expect(changed).toBeLessThan(BRAIN_SIZE * 0.25);
  });
});

describe('genome', () => {
  it('measures relatedness: self 0 < child < stranger', () => {
    const rng = new Rng(3);
    const g = randomGenome(rng);
    const child = mutateGenome(g, rng);
    expect(genomeDistance(g, g)).toBe(0);
    expect(genomeDistance(g, child)).toBeGreaterThan(0);
    expect(genomeDistance(g, child)).toBeLessThan(genomeDistance(g, randomGenome(rng)));
  });
});

describe('grid', () => {
  it('finds neighbours across the wrap-around edge', () => {
    const grid = new Grid(1000, 1000, 100, 10);
    grid.clear(10);
    grid.insert(0, 995, 500);
    grid.insert(1, 500, 500);
    const found: number[] = [];
    grid.query(5, 500, 30, (i) => found.push(i));
    expect(found).toEqual([0]);
  });
});

describe('flow', () => {
  const flow = new Flow(1000, 700);
  const v = (x: number, y: number) => {
    const o = [0, 0];
    flow.at(x, y, 12.3, o);
    return o;
  };
  it('tiles seamlessly', () => {
    expect(v(0, 200)[0]).toBeCloseTo(v(1000, 200)[0], 4);
    expect(v(300, 0)[1]).toBeCloseTo(v(300, 700)[1], 4);
  });
  it('is divergence-free, so plankton never bunches up', () => {
    const h = 0.01;
    for (const [x, y] of [[100, 100], [420, 333], [870, 650]]) {
      const div = (v(x + h, y)[0] - v(x - h, y)[0]) / (2 * h) + (v(x, y + h)[1] - v(x, y - h)[1]) / (2 * h);
      expect(Math.abs(div)).toBeLessThan(1e-3);
    }
  });
});

describe('world', () => {
  it('a grazer that swims into plankton gains energy', () => {
    const w = quietWorld();
    clearFood(w);
    const c = w.addCreature({...randomGenome(w.rng), diet: 0, brain: wired(0, -5)}, 400, 400);
    w.feed(400, 400, 30);
    const before = c.energy;
    w.step();
    expect(c.eaten).toBeGreaterThan(0);
    expect(c.energy).toBeGreaterThan(before);
  });

  it('a hunter that bites a smaller creature kills it and its body becomes plankton', () => {
    const w = quietWorld();
    clearFood(w);
    const hunter = w.addCreature({...randomGenome(w.rng), size: 14, diet: 1, brain: wired(5, 5)}, 400, 400);
    const prey = w.addCreature({...randomGenome(w.rng), size: 6, diet: 0, brain: wired(0, -5)}, 410, 400);
    const before = hunter.energy;
    w.step();
    expect(prey.alive).toBe(false);
    expect(w.creatures).not.toContain(prey);
    expect(hunter.kills).toBe(1);
    expect(hunter.energy).toBeGreaterThan(before);
    expect(w.food.count).toBeGreaterThan(0);
    expect(w.events.some((e) => e.type === 'kill')).toBe(true);
  });

  it('only dedicated hunters take prey as big as themselves; nobody takes much bigger prey', () => {
    expect(canEat(1, 10, 10)).toBe(true);
    expect(canEat(0.4, 10, 10)).toBe(false);
    expect(canEat(1, 10, 14)).toBe(false);
    expect(canEat(0.2, 14, 5)).toBe(false); // grazers never hunt
    const w = quietWorld();
    w.addCreature({...randomGenome(w.rng), size: 10, diet: 0.4, brain: wired(5, 5)}, 400, 400);
    const other = w.addCreature({...randomGenome(w.rng), size: 10, diet: 0, brain: wired(0, -5)}, 408, 400);
    w.step();
    expect(other.alive).toBe(true);
  });

  it('a well-fed mature creature splits into a mutated child of the next generation', () => {
    const w = quietWorld();
    const c = w.addCreature({...randomGenome(w.rng), brain: wired(0, -5)}, 400, 400);
    c.age = 10;
    c.energy = c.maxEnergy;
    w.step();
    expect(w.creatures).toHaveLength(2);
    const kid = w.creatures.find((k) => k !== c) as Creature;
    expect(kid.generation).toBe(1);
    expect(kid.parentId).toBe(c.id);
    expect(kid.genome).not.toBe(c.genome);
    expect(c.energy).toBeLessThan(c.maxEnergy * 0.5);
  });

  it('starving creatures die and leave plankton behind', () => {
    const w = quietWorld();
    clearFood(w);
    const c = w.addCreature(randomGenome(w.rng), 400, 400);
    c.energy = 0.001;
    w.step();
    expect(w.creatures).toHaveLength(0);
    expect(w.food.count).toBeGreaterThan(0);
  });

  it('is fully deterministic for a seed', () => {
    const run = () => {
      const w = new World({width: 900, height: 900, seed: 77, initial: 40});
      for (let i = 0; i < 400; i++) w.step();
      return w.creatures.map((c) => [c.id, c.x.toFixed(3), c.y.toFixed(3), c.energy.toFixed(3)]);
    };
    expect(run()).toEqual(run());
  });

  it('runs for minutes without NaNs, extinction or a population explosion', () => {
    const w = new World({width: 1000, height: 1000, seed: 9, initial: 60});
    for (let i = 0; i < 30 * 120; i++) w.step();
    expect(w.creatures.length).toBeGreaterThanOrEqual(10);
    expect(w.creatures.length).toBeLessThanOrEqual(300);
    for (const c of w.creatures) {
      expect(Number.isFinite(c.x + c.y + c.energy + c.angle)).toBe(true);
    }
    expect(w.history.length).toBeGreaterThan(100);
  }, 30000);
});

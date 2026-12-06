import {HID, IN, OUT, think} from './brain';
import {Flow} from './flow';
import {type Genome, genomeDistance, mutateGenome, randomGenome} from './genome';
import {Grid, wrapDelta} from './grid';
import {speciesName} from './names';
import {Rng} from './rng';

export const DT = 1 / 30;
export const FOOD_ENERGY = 9;
const SPECIATION = 1.9;
const MIGRATION_EVERY = 30; // seconds between small groups of migrants
const BITE_COOLDOWN = 0.4;
const MATURITY = 4; // seconds before a creature can split
const HISTORY = 600;

export type Creature = {
  id: number;
  genome: Genome;
  speciesId: number;
  parentId: number;
  generation: number;
  x: number;
  y: number;
  px: number; // position last tick, for render interpolation
  py: number;
  vx: number;
  vy: number;
  angle: number;
  energy: number;
  maxEnergy: number;
  mass: number;
  age: number;
  lifespan: number;
  alive: boolean;
  // behaviour (latest brain outputs, mapped)
  thrust: number;
  turn: number;
  glow: number;
  bite: number;
  lastBite: number;
  /** Swimming animation phase, advanced by speed. */
  phase: number;
  // brain state, kept for the inspector
  input: Float32Array;
  hidden: Float32Array;
  output: Float32Array;
  // life story
  born: number;
  eaten: number;
  kills: number;
  children: number;
};

export type Species = {
  id: number;
  name: string;
  hue: number;
  founder: Genome;
  parentSpecies: number;
  count: number;
  peak: number;
  births: number;
  kills: number;
  firstSeen: number;
  extinctAt: number | null;
};

export type SimEvent =
  | {type: 'birth'; id: number; parentId: number; x: number; y: number; hue: number; speciesId: number}
  | {type: 'death'; id: number; x: number; y: number; hue: number}
  | {type: 'kill'; preyId: number; x: number; y: number; hue: number; preyHue: number}
  | {type: 'species'; x: number; y: number; hue: number; speciesId: number; name: string}
  | {type: 'extinct'; speciesId: number; name: string};

export type Sample = {t: number; total: number; food: number; bySpecies: Map<number, number>; meanDiet: number};

export type WorldOptions = {
  width: number;
  height: number;
  seed?: number;
  initial?: number;
  starters?: Genome[];
  foodRate?: number; // plankton particles per second
  maxFood?: number;
  maxCreatures?: number;
  minCreatures?: number;
};

/** Plankton in parallel typed arrays; eaten particles are compacted away once per tick. */
class Plankton {
  x: Float32Array;
  y: Float32Array;
  e: Float32Array;
  count = 0;
  constructor(readonly capacity: number) {
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.e = new Float32Array(capacity);
  }
  add(x: number, y: number, e: number) {
    if (this.count >= this.capacity) return false;
    this.x[this.count] = x;
    this.y[this.count] = y;
    this.e[this.count] = e;
    this.count++;
    return true;
  }
  compact() {
    let j = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.e[i] > 0) {
        this.x[j] = this.x[i];
        this.y[j] = this.y[i];
        this.e[j] = this.e[i];
        j++;
      }
    }
    this.count = j;
  }
}

/** Can a hunter with this diet and size eat a creature of `preySize`? Dedicated hunters take bigger prey. */
export const canEat = (diet: number, size: number, preySize: number) => diet > 0.3 && preySize < size * (0.75 + 0.6 * diet);

export class World {
  readonly width: number;
  readonly height: number;
  readonly rng: Rng;
  readonly flow: Flow;
  readonly food: Plankton;
  readonly creatures: Creature[] = [];
  readonly species = new Map<number, Species>();
  readonly history: Sample[] = [];
  events: SimEvent[] = [];
  t = 0;
  tick = 0;
  foodRate: number;
  maxCreatures: number;
  minCreatures: number;
  stats = {births: 0, deaths: 0, kills: 0, maxGeneration: 0, speciesEver: 0};
  starters: Genome[];

  private nextId = 1;
  private nextSpecies = 1;
  private cGrid: Grid;
  private fGrid: Grid;
  private tmp = new Float32Array(2);
  private near = new Float64Array(3);
  private ndx = new Float64Array(3);
  private ndy = new Float64Array(3);

  constructor(o: WorldOptions) {
    this.width = o.width;
    this.height = o.height;
    this.rng = new Rng(o.seed ?? 1);
    this.flow = new Flow(o.width, o.height);
    this.food = new Plankton(o.maxFood ?? 1400);
    // Food and the population cap scale with the sea's area (tuned on 1000 × 1600).
    const area = (o.width * o.height) / 1.6e6;
    this.foodRate = o.foodRate ?? 30 * area;
    this.maxCreatures = o.maxCreatures ?? Math.round(300 * area);
    this.minCreatures = o.minCreatures ?? 10;
    // The sea is seeded from a handful of founding lineages, so species visibly diverge from them.
    this.starters = o.starters?.length
      ? o.starters
      : Array.from({length: 6}, (_, i) => {
          const g = randomGenome(this.rng);
          return i === 0 ? {...g, diet: 0.8, size: 12.5, sense: 190} : g; // one lineage starts as a hunter
        });
    this.cGrid = new Grid(o.width, o.height, 120, 1024);
    this.fGrid = new Grid(o.width, o.height, 60, this.food.capacity);
    for (let i = 0; i < (o.initial ?? 60); i++) this.spawnNewcomer();
    for (let i = 0; i < this.food.capacity * 0.5; i++) this.spawnPlankton();
  }

  // ───────────────────────────── population ─────────────────────────────

  addCreature(genome: Genome, x: number, y: number, parent?: Creature): Creature {
    const mass = (genome.size / 8) ** 2;
    const maxEnergy = 120 * mass;
    const c: Creature = {
      id: this.nextId++,
      genome,
      speciesId: 0,
      parentId: parent?.id ?? 0,
      generation: parent ? parent.generation + 1 : 0,
      x: this.wrapX(x),
      y: this.wrapY(y),
      px: this.wrapX(x),
      py: this.wrapY(y),
      vx: 0,
      vy: 0,
      angle: this.rng.range(0, Math.PI * 2),
      energy: maxEnergy * 0.5,
      maxEnergy,
      mass,
      age: 0,
      lifespan: 100 + 40 * Math.sqrt(mass) + this.rng.range(-15, 15),
      alive: true,
      thrust: 0,
      turn: 0,
      glow: 0.5,
      bite: 0,
      lastBite: -10,
      phase: this.rng.range(0, 10),
      input: new Float32Array(IN),
      hidden: new Float32Array(HID),
      output: new Float32Array(OUT),
      born: this.t,
      eaten: 0,
      kills: 0,
      children: 0,
    };
    c.speciesId = this.classify(c, parent);
    this.creatures.push(c);
    this.stats.maxGeneration = Math.max(this.stats.maxGeneration, c.generation);
    return c;
  }

  /** Species: inherit the parent's unless the genome has drifted far from that species' founder. */
  private classify(c: Creature, parent?: Creature): number {
    const from = parent ? this.species.get(parent.speciesId) : undefined;
    if (from && genomeDistance(c.genome, from.founder) <= SPECIATION) {
      from.births++;
      return from.id;
    }
    if (!parent) {
      // A newcomer joins an existing species if it is close enough to one.
      for (const s of this.species.values()) {
        if (s.extinctAt === null && genomeDistance(c.genome, s.founder) <= SPECIATION) return s.id;
      }
    }
    const s: Species = {
      id: this.nextSpecies++,
      name: speciesName(c.genome, this.rng),
      hue: c.genome.hue,
      founder: c.genome,
      parentSpecies: from?.id ?? 0,
      count: 0,
      peak: 0,
      births: 1,
      kills: 0,
      firstSeen: this.t,
      extinctAt: null,
    };
    this.species.set(s.id, s);
    this.stats.speciesEver++;
    if (parent) this.events.push({type: 'species', x: c.x, y: c.y, hue: s.hue, speciesId: s.id, name: s.name});
    return s.id;
  }

  /** A starting lineage: grazers four times out of five, so hunters start as a minority. */
  private pickStarter() {
    const grazers = this.starters.filter((g) => g.diet < 0.5);
    const hunters = this.starters.filter((g) => g.diet >= 0.5);
    const pool = hunters.length && (!grazers.length || this.rng.next() < 0.2) ? hunters : grazers;
    return this.rng.pick(pool);
  }

  spawnNewcomer() {
    const g = mutateGenome(this.pickStarter(), this.rng);
    this.addCreature(g, this.rng.range(0, this.width), this.rng.range(0, this.height));
  }

  // ───────────────────────────── plankton ─────────────────────────────

  /** Plankton blooms drift slowly around the sea; most new plankton appears near them. */
  vents(t = this.t) {
    return [0, 1, 2, 3].map((i) => ({
      x: this.width * (0.5 + 0.36 * Math.sin(t * 0.011 * (i + 1) + i * 1.7)),
      y: this.height * (0.5 + 0.38 * Math.cos(t * 0.009 * (i + 2) + i * 2.3)),
    }));
  }

  private spawnPlankton() {
    if (this.rng.next() < 0.72) {
      const v = this.rng.pick(this.vents());
      return this.food.add(this.wrapX(v.x + this.rng.gauss() * 75), this.wrapY(v.y + this.rng.gauss() * 75), FOOD_ENERGY);
    }
    return this.food.add(this.rng.range(0, this.width), this.rng.range(0, this.height), FOOD_ENERGY);
  }

  /** A burst of plankton where the viewer taps. */
  feed(x: number, y: number, amount = 40) {
    for (let i = 0; i < amount; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const r = Math.sqrt(this.rng.next()) * 60;
      this.food.add(this.wrapX(x + Math.cos(a) * r), this.wrapY(y + Math.sin(a) * r), FOOD_ENERGY);
    }
  }

  creatureAt(x: number, y: number, slop = 18): Creature | null {
    let best: Creature | null = null;
    let bestD = Infinity;
    for (const c of this.creatures) {
      const d = Math.hypot(wrapDelta(x, c.x, this.width), wrapDelta(y, c.y, this.height));
      if (d < c.genome.size + slop && d < bestD) {
        best = c;
        bestD = d;
      }
    }
    return best;
  }

  // ───────────────────────────── the tick ─────────────────────────────

  step(dt = DT) {
    this.t += dt;
    this.tick++;
    const {food, creatures} = this;

    // Index everyone for neighbour queries.
    this.cGrid.clear(creatures.length);
    for (let i = 0; i < creatures.length; i++) this.cGrid.insert(i, creatures[i].x, creatures[i].y);
    this.fGrid.clear(food.count);
    for (let i = 0; i < food.count; i++) this.fGrid.insert(i, food.x[i], food.y[i]);

    const born: Creature[] = [];
    for (const c of creatures) {
      if (!c.alive) continue;
      // Brains run at 15 Hz, half the population on each tick; bodies move every tick.
      if ((this.tick + c.id) % 2 === 0 || c.age < DT * 2) {
        this.sense(c);
        think(c.genome.brain, c.input, c.hidden, c.output);
      }
      this.act(c, dt);
      this.graze(c);
      this.hunt(c);
      this.live(c, dt, born);
    }

    // Remove the dead; their bodies return to the sea as plankton.
    for (let i = creatures.length - 1; i >= 0; i--) {
      const c = creatures[i];
      if (c.alive) continue;
      creatures.splice(i, 1);
    }
    for (const b of born) creatures.push(b);
    food.compact();

    // Plankton drifts on the current and keeps blooming.
    const v = this.tmp;
    for (let i = 0; i < food.count; i++) {
      this.flow.at(food.x[i], food.y[i], this.t, v);
      food.x[i] = this.wrapX(food.x[i] + v[0] * dt);
      food.y[i] = this.wrapY(food.y[i] + v[1] * dt);
    }
    let spawn = this.foodRate * dt;
    while (spawn >= 1 || this.rng.next() < spawn) {
      this.spawnPlankton();
      spawn -= 1;
    }

    while (creatures.length < this.minCreatures) this.spawnNewcomer();
    // Migrants keep the gene pool from collapsing into one lineage.
    if (this.tick % Math.round(MIGRATION_EVERY / dt) === 0 && creatures.length < this.maxCreatures - 4) {
      const g = this.pickStarter();
      const x = this.rng.range(0, this.width), y = this.rng.range(0, this.height);
      for (let i = 0; i < 3; i++) this.addCreature(mutateGenome(g, this.rng), x + this.rng.gauss() * 30, y + this.rng.gauss() * 30);
    }
    this.census();
  }

  private sense(c: Creature) {
    const {food, width: W, height: H} = this;
    const r = c.genome.sense;
    const r2 = r * r;
    let fd = r2, fdx = 0, fdy = 0, density = 0;
    const fg = this.fGrid;
    const fn = fg.cells(c.x, c.y, r);
    const hw = W / 2, hh = H / 2;
    for (let k = 0; k < fn; k++) {
      for (let i = fg.head[fg.buf[k]]; i !== -1; i = fg.next[i]) {
        let dx = food.x[i] - c.x;
        if (dx > hw) dx -= W; else if (dx < -hw) dx += W;
        let dy = food.y[i] - c.y;
        if (dy > hh) dy -= H; else if (dy < -hh) dy += H;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          if (d2 < r2 * 0.25) density++;
          if (d2 < fd) (fd = d2), (fdx = dx), (fdy = dy);
        }
      }
    }
    const near = this.near.fill(r2); // prey, threat, kin
    const ndx = this.ndx, ndy = this.ndy;
    const cs = this.creatures;
    const cg = this.cGrid;
    const cn = cg.cells(c.x, c.y, r);
    const size = c.genome.size;
    for (let k = 0; k < cn; k++) {
      for (let i = cg.head[cg.buf[k]]; i !== -1; i = cg.next[i]) {
        const o = cs[i];
        if (o === c || !o.alive) continue;
        let dx = o.x - c.x;
        if (dx > hw) dx -= W; else if (dx < -hw) dx += W;
        let dy = o.y - c.y;
        if (dy > hh) dy -= H; else if (dy < -hh) dy += H;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        let kind = -1;
        if (canEat(o.genome.diet, o.genome.size, size)) kind = 1;
        else if (canEat(c.genome.diet, size, o.genome.size) || o.genome.size * 1.12 < size) kind = 0;
        else if (o.speciesId === c.speciesId) kind = 2;
        if (kind >= 0 && d2 < near[kind]) (near[kind] = d2), (ndx[kind] = dx), (ndy[kind] = dy);
      }
    }
    const inp = c.input;
    const put = (at: number, d2: number, dx: number, dy: number) => {
      if (d2 >= r2) {
        inp[at] = inp[at + 1] = inp[at + 2] = 0;
        return;
      }
      const rel = Math.atan2(dy, dx) - c.angle;
      inp[at] = Math.sin(rel);
      inp[at + 1] = Math.cos(rel);
      inp[at + 2] = 1 - Math.sqrt(d2) / r;
    };
    put(0, fd, fdx, fdy);
    for (let k = 0; k < 3; k++) put(3 + k * 3, near[k], ndx[k], ndy[k]);
    inp[12] = (c.energy / c.maxEnergy) * 2 - 1;
    inp[13] = Math.min(1, Math.hypot(c.vx, c.vy) / this.topSpeed(c));
    inp[14] = c.output[2];
    inp[15] = c.output[3];
    inp[16] = Math.min(1, density / 8);
    inp[17] = Math.sin(c.age * 3);
  }

  private topSpeed(c: Creature) {
    // Hunters carry more muscle: faster, but it costs them (see live()).
    return ((1 + 0.55 * c.genome.diet) * 120) / Math.sqrt(c.mass);
  }

  private act(c: Creature, dt: number) {
    const o = c.output;
    c.thrust = (o[0] + 1) / 2;
    c.turn = o[1];
    c.glow = (o[4] + 1) / 2;
    c.bite = o[5];
    c.angle += c.turn * (4 / Math.sqrt(c.mass + 0.5)) * dt;
    const accel = (c.thrust * 270 * (1 + 0.55 * c.genome.diet)) / Math.sqrt(c.mass);
    c.vx += Math.cos(c.angle) * accel * dt;
    c.vy += Math.sin(c.angle) * accel * dt;
    const drag = Math.exp(-2.3 * dt);
    c.vx *= drag;
    c.vy *= drag;
    this.flow.at(c.x, c.y, this.t, this.tmp);
    c.px = c.x;
    c.py = c.y;
    c.x = this.wrapX(c.x + (c.vx + this.tmp[0] * 0.5) * dt);
    c.y = this.wrapY(c.y + (c.vy + this.tmp[1] * 0.5) * dt);
    c.phase += dt * (2 + Math.hypot(c.vx, c.vy) * 0.12);
  }

  private graze(c: Creature) {
    const gain = FOOD_ENERGY * (1 - c.genome.diet) ** 1.5;
    if (gain < 0.2) return;
    const {food} = this;
    const reach = c.genome.size + 3;
    const fg = this.fGrid;
    const n = fg.cells(c.x, c.y, reach);
    for (let k = 0; k < n; k++) {
      for (let i = fg.head[fg.buf[k]]; i !== -1; i = fg.next[i]) {
        if (food.e[i] <= 0 || c.energy >= c.maxEnergy) continue;
        const dx = wrapDelta(c.x, food.x[i], this.width);
        const dy = wrapDelta(c.y, food.y[i], this.height);
        if (dx * dx + dy * dy < reach * reach) {
          food.e[i] = 0;
          c.energy = Math.min(c.maxEnergy, c.energy + gain);
          c.eaten++;
        }
      }
    }
  }

  private hunt(c: Creature) {
    if (c.bite <= 0 || c.genome.diet < 0.3 || this.t - c.lastBite < BITE_COOLDOWN) return;
    let prey: Creature | null = null;
    const cs = this.creatures;
    this.cGrid.query(c.x, c.y, c.genome.size * 2, (i) => {
      const o = cs[i];
      if (prey || o === c || !o.alive || !canEat(c.genome.diet, c.genome.size, o.genome.size)) return;
      const d = Math.hypot(wrapDelta(c.x, o.x, this.width), wrapDelta(c.y, o.y, this.height));
      if (d < c.genome.size + o.genome.size * 0.6) prey = o;
    });
    c.lastBite = this.t;
    c.energy -= 0.4 * c.mass; // lunging costs something even when it misses
    if (!prey) return;
    const p = prey as Creature;
    p.alive = false;
    const gain = (p.energy * 0.6 + p.mass * 90) * c.genome.diet ** 1.5;
    c.energy = Math.min(c.maxEnergy, c.energy + gain);
    c.kills++;
    const sp = this.species.get(c.speciesId);
    if (sp) sp.kills++;
    this.stats.kills++;
    this.stats.deaths++;
    this.events.push({type: 'kill', preyId: p.id, x: p.x, y: p.y, hue: c.genome.hue, preyHue: p.genome.hue});
    this.scatter(p, 1);
  }

  private live(c: Creature, dt: number, born: Creature[]) {
    const g = c.genome;
    const burn =
      0.15 +
      0.9 * c.mass ** 0.8 +
      0.5 * (g.sense / 150) ** 2 +
      2.2 * c.thrust * c.thrust * c.mass +
      0.3 * c.glow +
      0.5 * g.diet * c.mass;
    c.energy -= burn * dt;
    c.age += dt;
    if (c.energy <= 0 || c.age > c.lifespan) {
      c.alive = false;
      this.stats.deaths++;
      this.events.push({type: 'death', id: c.id, x: c.x, y: c.y, hue: g.hue});
      this.scatter(c, 3);
      return;
    }
    const population = this.creatures.length + born.length;
    if (c.age > MATURITY && c.energy > g.fertility * c.maxEnergy && population < this.maxCreatures) {
      const child = mutateGenome(g, this.rng);
      const a = c.angle + Math.PI + this.rng.range(-0.8, 0.8);
      const kid = this.addCreature(child, c.x + Math.cos(a) * g.size * 2, c.y + Math.sin(a) * g.size * 2, c);
      this.creatures.pop(); // addCreature pushed it; append after the loop instead
      kid.energy = c.energy * 0.42;
      kid.angle = a;
      c.energy *= 0.45;
      c.children++;
      born.push(kid);
      this.stats.births++;
      this.events.push({type: 'birth', id: kid.id, parentId: c.id, x: kid.x, y: kid.y, hue: kid.genome.hue, speciesId: kid.speciesId});
    }
  }

  /** Nutrients return to the water: a body becomes a small cloud of plankton. */
  private scatter(c: Creature, perMass: number) {
    const n = Math.max(2, Math.min(16, Math.round(c.mass * perMass) + 1));
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const r = this.rng.range(0, c.genome.size * 1.5);
      this.food.add(this.wrapX(c.x + Math.cos(a) * r), this.wrapY(c.y + Math.sin(a) * r), FOOD_ENERGY);
    }
  }

  private census() {
    for (const s of this.species.values()) s.count = 0;
    for (const c of this.creatures) {
      const s = this.species.get(c.speciesId);
      if (s) s.count++;
    }
    for (const s of this.species.values()) {
      s.peak = Math.max(s.peak, s.count);
      if (s.count === 0 && s.extinctAt === null && this.t - s.firstSeen > 1) {
        s.extinctAt = this.t;
        this.events.push({type: 'extinct', speciesId: s.id, name: s.name});
      }
      if (s.count > 0) s.extinctAt = null;
    }
    if (this.events.length > 400) this.events.splice(0, this.events.length - 400);
    if (this.tick % 30 === 0) {
      const bySpecies = new Map<number, number>();
      let diet = 0;
      for (const c of this.creatures) {
        bySpecies.set(c.speciesId, (bySpecies.get(c.speciesId) ?? 0) + 1);
        diet += c.genome.diet;
      }
      this.history.push({t: this.t, total: this.creatures.length, food: this.food.count, bySpecies, meanDiet: diet / Math.max(1, this.creatures.length)});
      if (this.history.length > HISTORY) this.history.shift();
    }
  }

  wrapX(x: number) {
    return ((x % this.width) + this.width) % this.width;
  }
  wrapY(y: number) {
    return ((y % this.height) + this.height) % this.height;
  }
}

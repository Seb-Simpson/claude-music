import type {Creature, World} from '../sim/world';

/**
 * Render-only anatomy. The simulation knows each creature as a point with a heading; the
 * renderer gives it a body that moves like an animal:
 *
 *  - every creature drags a spine of SPINE points that follows the path its head took, so
 *    hunters bend through their turns and jellies' tentacles stream out behind them;
 *  - a swimming wave travels down the spine, faster when the creature is swimming hard;
 *  - newborns unfurl from nothing, the starved fade and dissolve, the eaten vanish in a flash.
 *
 * Two kinds of instance come out of this: one "head" quad per creature (a jelly's bell, a
 * hunter's eyes, fins and lure) and many "segments", tapered capsules between spine points
 * (a hunter's body and tail, a jelly's tentacles and oral arm).
 */
export const SPINE = 9;
export const HEAD_STRIDE = 16;
export const SEG_STRIDE = 16;
const VISUAL = 1.7; // bodies are drawn larger than their physical radius
const GROW_TIME = 1.1;
const STARVE_FADE = 2.2;
const EATEN_FADE = 0.35;
/** Fish half-width along the spine, in body units (head to tail). */
const FISH_PROFILE = [0.4, 0.5, 0.52, 0.48, 0.41, 0.32, 0.23, 0.15, 0.1];
/** Jelly tentacles: lateral position at the bell margin, and relative length. */
const TENTACLES: [number, number][] = [[-1, 1], [-0.34, 0.86], [0.34, 0.92], [1, 1]];

type Body = {
  id: number;
  chain: Float32Array;
  fish: boolean;
  s: number; // body unit (world units)
  seg: number; // spine segment length at full size
  hue: number;
  diet: number;
  glow: number;
  energy: number;
  phase: number;
  speed: number;
  heading: number;
  born: number;
  died: number;
  fade: number;
};

const easeOutBack = (x: number) => {
  const c = 1.4;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};

export class Bodies {
  private map = new Map<number, Body>();
  private eaten = new Set<number>();
  heads = new Float32Array(HEAD_STRIDE * 512);
  segs = new Float32Array(SEG_STRIDE * 8192);
  headCount = 0;
  segCount = 0;
  /** Centre and radius of the selected body, for its ring (radius 0 when nothing is selected). */
  selection = {x: 0, y: 0, r: 0};
  // scratch for one spine's rendered points
  private px = new Float32Array(SPINE);
  private py = new Float32Array(SPINE);
  private nx = new Float32Array(SPINE);
  private ny = new Float32Array(SPINE);

  /** Call for every 'kill' event so the victim vanishes quickly instead of slowly fading. */
  noteEaten(id: number) {
    this.eaten.add(id);
  }

  clear() {
    this.map.clear();
    this.eaten.clear();
  }

  get(id: number) {
    return this.map.get(id);
  }

  /** Advance every body to this frame and pack the instance buffers. */
  update(world: World, alpha: number, time: number, dt: number, selectedId: number, cam: {x: number; y: number; viewW: number; viewH: number}) {
    const W = world.width, H = world.height;
    const live = new Set<number>();
    for (const c of world.creatures) {
      live.add(c.id);
      let b = this.map.get(c.id);
      let hx = c.x, hy = c.y;
      const dx = c.x - c.px, dy = c.y - c.py;
      if (Math.abs(dx) < W / 2 && Math.abs(dy) < H / 2) {
        hx = c.px + dx * alpha;
        hy = c.py + dy * alpha;
      }
      if (!b) b = this.spawn(c, hx, hy, time);
      b.glow += (c.glow - b.glow) * (1 - Math.exp(-dt * 6));
      b.energy = c.energy / c.maxEnergy;
      b.phase = c.phase;
      b.speed = Math.min(1, Math.hypot(c.vx, c.vy) / 90);
      const grow = this.grow(b, time);
      // The spine's first point sits a little ahead of the centre for fish (their snout).
      const lead = b.fish ? 0.55 * b.s * grow : 0;
      this.follow(b, hx + Math.cos(c.angle) * lead, hy + Math.sin(c.angle) * lead, c.angle, dt, grow, W, H);
    }
    // The dead: sink, fade and dissolve.
    for (const b of this.map.values()) {
      if (live.has(b.id)) continue;
      if (b.died < 0) {
        b.died = time;
        b.fade = this.eaten.has(b.id) ? EATEN_FADE : STARVE_FADE;
        this.eaten.delete(b.id);
      }
      if (time - b.died > b.fade) {
        this.map.delete(b.id);
        continue;
      }
      for (let i = 0; i < SPINE; i++) b.chain[i * 2 + 1] += 7 * dt;
      b.phase += dt * 0.8;
      b.glow *= Math.exp(-dt * 1.5);
    }
    this.pack(time, selectedId, cam, W, H);
  }

  private spawn(c: Creature, x: number, y: number, time: number): Body {
    const fish = c.genome.diet >= 0.45;
    const s = c.genome.size * VISUAL;
    const seg = fish ? (2.25 * s) / (SPINE - 1) : (6.2 * s) / (SPINE - 1);
    const chain = new Float32Array(SPINE * 2);
    const ux = Math.cos(c.angle), uy = Math.sin(c.angle);
    for (let i = 0; i < SPINE; i++) {
      chain[i * 2] = x - ux * seg * i * 0.1;
      chain[i * 2 + 1] = y - uy * seg * i * 0.1;
    }
    const b: Body = {
      id: c.id, chain, fish, s, seg,
      hue: c.genome.hue, diet: c.genome.diet, glow: c.glow, energy: 1, phase: c.phase, speed: 0,
      heading: c.angle,
      // Creatures already grown when first seen (e.g. after a tab switch) don't replay their birth.
      born: c.age < 0.6 ? time - c.age : time - GROW_TIME,
      died: -1, fade: 1,
    };
    this.map.set(c.id, b);
    return b;
  }

  private grow(b: Body, time: number) {
    const k = Math.min(1, (time - b.born) / GROW_TIME);
    return Math.max(0.04, easeOutBack(k));
  }

  /** Follow-the-leader spine with a gentle pull back toward straight, on an unwrapped torus. */
  private follow(b: Body, hx: number, hy: number, angle: number, dt: number, grow: number, W: number, H: number) {
    const ch = b.chain;
    let dx = hx - ch[0], dy = hy - ch[1];
    dx -= W * Math.round(dx / W);
    dy -= H * Math.round(dy / H);
    ch[0] += dx;
    ch[1] += dy;
    // Keep the coordinates near the world so float precision never drifts.
    const sx = W * Math.floor(ch[0] / W), sy = H * Math.floor(ch[1] / H);
    if (sx || sy) for (let i = 0; i < SPINE; i++) (ch[i * 2] -= sx), (ch[i * 2 + 1] -= sy);
    const seg = b.seg * grow;
    const k = 1 - Math.exp(-dt * (b.fish ? 9 : 2.2));
    // Like vertebrae, each joint can only bend so far, so a body never curls into a ball.
    const maxBend = b.fish ? 0.2 : 0.42;
    const cosB = Math.cos(maxBend), sinB = Math.sin(maxBend);
    // Backward direction of the previous segment (for the first joint: straight behind the head).
    let bx = -Math.cos(angle), by = -Math.sin(angle);
    for (let i = 1; i < SPINE; i++) {
      const ax = ch[(i - 1) * 2], ay = ch[(i - 1) * 2 + 1];
      // Ease toward straight behind the previous segment, then hold the segment length.
      let x = ch[i * 2] + (ax + bx * seg - ch[i * 2]) * k;
      let y = ch[i * 2 + 1] + (ay + by * seg - ch[i * 2 + 1]) * k;
      let dx = x - ax, dy = y - ay;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const dot = dx * bx + dy * by, cross = bx * dy - by * dx;
      if (dot < cosB) {
        const sgn = cross < 0 ? -1 : 1;
        dx = bx * cosB - by * sinB * sgn;
        dy = by * cosB + bx * sinB * sgn;
      }
      x = ax + dx * seg;
      y = ay + dy * seg;
      ch[i * 2] = x;
      ch[i * 2 + 1] = y;
      bx = dx;
      by = dy;
    }
    b.heading = Math.atan2(ch[1] - ch[3], ch[0] - ch[2]);
  }

  private pack(time: number, selectedId: number, cam: {x: number; y: number; viewW: number; viewH: number}, W: number, H: number) {
    this.headCount = 0;
    this.segCount = 0;
    this.selection.r = 0;
    const need = this.map.size;
    if (this.heads.length < need * HEAD_STRIDE) this.heads = new Float32Array(need * HEAD_STRIDE * 2);
    if (this.segs.length < need * 40 * SEG_STRIDE) this.segs = new Float32Array(need * 40 * SEG_STRIDE * 2);
    const mx = cam.viewW / 2, my = cam.viewH / 2;
    for (const b of this.map.values()) {
      // Cull bodies (and their tentacles) that are nowhere near the view.
      let ox = b.chain[0] - cam.x, oy = b.chain[1] - cam.y;
      ox -= W * Math.round(ox / W);
      oy -= H * Math.round(oy / H);
      const reach = b.s * 8;
      if (Math.abs(ox) > mx + reach || Math.abs(oy) > my + reach) continue;

      const grow = this.grow(b, time);
      const alive = b.died < 0;
      const fade = alive ? 1 : 1 - (time - b.died) / b.fade;
      const dissolve = alive ? 0 : 1 - fade;
      const s = b.s * grow;
      const sel = b.id === selectedId ? 1 : 0;

      const h = this.heads, o = this.headCount++ * HEAD_STRIDE;
      h[o] = b.chain[0]; h[o + 1] = b.chain[1]; h[o + 2] = b.heading; h[o + 3] = s;
      h[o + 4] = b.hue; h[o + 5] = b.glow; h[o + 6] = b.diet; h[o + 7] = b.phase;
      h[o + 8] = b.energy; h[o + 9] = sel; h[o + 10] = b.speed; h[o + 11] = fade;
      h[o + 12] = b.fish ? 1 : 0; h[o + 13] = dissolve; h[o + 14] = b.id % 97; h[o + 15] = 0;

      if (sel && alive) {
        // Fish: around the middle of the body; jellies: around the bell and the top of the tentacles.
        const m = b.fish ? 4 : 1;
        this.selection.x = (b.chain[0] + b.chain[m * 2]) / 2;
        this.selection.y = (b.chain[1] + b.chain[m * 2 + 1]) / 2;
        this.selection.r = s * (b.fish ? 2.1 : 1.9);
      }
      this.spinePoints(b, s);
      if (b.fish) this.fishSegments(b, s, fade, dissolve, sel);
      else this.jellySegments(b, s, fade, dissolve, sel);
    }
  }

  /** Rendered spine: the chain plus a travelling swim wave, with per-point normals. */
  private spinePoints(b: Body, s: number) {
    const {px, py, nx, ny} = this;
    const ch = b.chain;
    for (let i = 0; i < SPINE; i++) {
      const j0 = Math.max(0, i - 1), j1 = Math.min(SPINE - 1, i + 1);
      let tx = ch[j0 * 2] - ch[j1 * 2], ty = ch[j0 * 2 + 1] - ch[j1 * 2 + 1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      nx[i] = -ty;
      ny[i] = tx;
      const t = i / (SPINE - 1);
      const amp = b.fish ? 0.2 * (0.45 + b.speed) * t ** 1.3 : 0;
      const w = Math.sin(b.phase * 1.4 - t * 5.2) * amp * s;
      px[i] = ch[i * 2] + nx[i] * w;
      py[i] = ch[i * 2 + 1] + ny[i] * w;
    }
  }

  private seg(ax: number, ay: number, bx: number, by: number, ra: number, rb: number, t0: number, t1: number, b: Body, fade: number, kind: number, dissolve: number, sel: number) {
    const d = this.segs, o = this.segCount++ * SEG_STRIDE;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = bx; d[o + 3] = by;
    d[o + 4] = ra; d[o + 5] = rb; d[o + 6] = t0; d[o + 7] = t1;
    d[o + 8] = b.hue; d[o + 9] = b.glow; d[o + 10] = b.diet; d[o + 11] = b.phase + (b.id % 13) * 0.37;
    d[o + 12] = fade; d[o + 13] = kind; d[o + 14] = b.energy + sel * 2; d[o + 15] = dissolve;
  }

  private fishSegments(b: Body, s: number, fade: number, dissolve: number, sel: number) {
    const {px, py} = this;
    // Leaner hunters are the more committed ones.
    const bulk = 1.15 - 0.35 * b.diet;
    for (let i = 0; i < SPINE - 1; i++) {
      this.seg(px[i], py[i], px[i + 1], py[i + 1], FISH_PROFILE[i] * s * bulk, FISH_PROFILE[i + 1] * s * bulk,
        i / (SPINE - 1), (i + 1) / (SPINE - 1), b, fade, 0, dissolve, sel);
    }
    // Tail fin: a fan beyond the last point, swung by the swim wave.
    const e = SPINE - 1;
    let ux = px[e] - px[e - 1], uy = py[e] - py[e - 1];
    const l = Math.hypot(ux, uy) || 1;
    ux /= l;
    uy /= l;
    const sw = Math.sin(b.phase * 1.4 - 5.6) * 0.35;
    const c = Math.cos(sw), sn = Math.sin(sw);
    const fx = ux * c - uy * sn, fy = ux * sn + uy * c;
    this.seg(px[e], py[e], px[e] + fx * 0.85 * s, py[e] + fy * 0.85 * s, 0.1 * s, 0.62 * s, 1, 1.3, b, fade, 2, dissolve, sel);
  }

  private jellySegments(b: Body, s: number, fade: number, dissolve: number, sel: number) {
    const {px, py, nx, ny} = this;
    const hx = Math.cos(b.heading), hy = Math.sin(b.heading);
    // Tentacles hang from the bell's margin, just behind its centre.
    const mx = px[0] - hx * 0.5 * s, my = py[0] - hy * 0.5 * s;
    TENTACLES.forEach(([side, len], j) => {
      let lx = mx + nx[0] * side * 0.62 * s, ly = my + ny[0] * side * 0.62 * s;
      for (let i = 1; i < SPINE; i++) {
        const t = i / (SPINE - 1);
        if (t > len + 0.01) break;
        const wave = Math.sin(b.phase * 1.1 - t * 6.5 + j * 1.9) * 0.42 * s * t;
        const spread = side * (0.62 + 0.45 * t) * s + wave;
        const x = px[i] - hx * 0.5 * s * (1 - t) + nx[i] * spread;
        const y = py[i] - hy * 0.5 * s * (1 - t) + ny[i] * spread;
        const r0 = 0.075 * s * (1 - 0.7 * ((i - 1) / (SPINE - 1))), r1 = 0.075 * s * (1 - 0.7 * t);
        this.seg(lx, ly, x, y, r0, r1, (i - 1) / (SPINE - 1), t, b, fade, 1, dissolve, sel);
        lx = x;
        ly = y;
      }
    });
    // A short, frilled oral arm down the middle.
    let lx = mx, ly = my;
    for (let i = 1; i <= 4; i++) {
      const t = i / (SPINE - 1);
      const wave = Math.sin(b.phase * 0.9 - t * 5 + 0.7) * 0.22 * s * t;
      const x = px[i] - hx * 0.5 * s * (1 - t) + nx[i] * wave;
      const y = py[i] - hy * 0.5 * s * (1 - t) + ny[i] * wave;
      this.seg(lx, ly, x, y, 0.2 * s * (1 - 0.35 * (t - 0.125)), 0.2 * s * (1 - 0.35 * t), (i - 1) / (SPINE - 1), t, b, fade, 3, dissolve, sel);
      lx = x;
      ly = y;
    }
  }
}

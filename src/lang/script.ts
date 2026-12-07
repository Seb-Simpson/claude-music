/**
 * Procedural writing systems.
 *
 * Every language gets a script of its own: a family of glyphs that share one hand, one set of
 * stroke habits and one way of using the box, while staying clearly distinguishable from each
 * other. A script is drawn from one of several families that build glyphs in genuinely different
 * ways:
 *
 *  - incised : straight cuts on a narrow node grid around vertical staves (carved-wood logic)
 *  - seal    : right-angled strokes on a square grid, interlocking like a stamp
 *  - hanging : drops, swags and tails hung from a headline that is written last (or, in some
 *              languages, standing on a ground line)
 *  - looped  : one flowing, slanted pen line of quarter and half turns and loops, plus a mark
 *  - brush   : two or three separate rounded strokes composed in a square, with hooks and dots
 *  - orbital : compass-drawn rings and arcs joined by ruled lines, a constructed look
 *
 * Coherence comes from shared structure: each language also picks its own proportions, slant,
 * grid, corner rounding, radii, stroke terminals and a small subset of its family's motifs, so two
 * "hanging" days still look like two different scripts, while every glyph of one day looks like
 * it was written by the same hand.
 *
 * Output: monoline SVG path strings in a 0..100 box, one string per pen movement, in a natural
 * writing order (top to bottom, left to right; a headline last). Only M, L, Q and C commands are
 * emitted, all coordinates within 5..95. Roots are 2-4 strokes and fill the box (about 76 units
 * tall). Affixes are 1-2 strokes, about 25-30 units across, drawn in the same 0..100 box so the UI
 * can give every glyph an identical box; they read as diacritic-sized marks between roots.
 *
 * Quality control: each candidate glyph is sampled to points and rejected if it is degenerate
 * (cramped, off-centre, strokes retracing one another, too much or too little ink, a stroke
 * floating free where the family draws connected figures), if it resembles a Latin letter or
 * digit, or if it is too close to, or a mirror image of, a glyph the script already has.
 * Dissimilarity is the share of one glyph's ink that has no ink of the other glyph within a small
 * tolerance, taken in the worse direction (so "the same glyph plus a twig" counts as too close).
 */
import type {GlyphShape} from '../core/types';
import {Rng} from '../core/rng';

export type ScriptFamily = 'incised' | 'seal' | 'hanging' | 'looped' | 'brush' | 'orbital';

export type ScriptStyle = {
  family: ScriptFamily;
  /** Width of the root glyph box in 0..100 units; roots are about 76 units tall, centred. */
  width: number;
  /** Forward slant in degrees (positive leans right). */
  slant: number;
  /** How curved the script is: 0 = straight segments only, 1 = all curves. Descriptive. */
  curvature: number;
  /** Corner rounding radius for right-angled strokes, in box units (0 = sharp). */
  corner: number;
  /** Reference line y: a headline (hanging, ~22) or ground line (~78); null when none. */
  bar: number | null;
  /** Grid resolution (nodes per axis) for grid-built families; 0 when not grid-built. */
  grid: number;
  /** Pen-turn radii the script's curves are drawn with (looped: small and large turns). */
  radii: number[];
  /** Probability that a glyph is built mirror-symmetric, where the family allows it. */
  symmetry: number;
  /** Family-specific bias in 0..1: twig direction, terminal curl, ring size, loopiness. */
  lean: number;
  /** The motifs (stroke components) this language's glyphs are composed from. */
  motifs: string[];
  /** Suggested monoline stroke width for rendering, in box units (6-8). */
  strokeWidth: number;
};

// ---------------------------------------------------------------------------------------------
// Geometry: strokes as M + L/Q/C segments, with sampling and affine transforms.

type P = [number, number];
type Seg = {k: 'L'; p: P} | {k: 'Q'; c: P; p: P} | {k: 'C'; a: P; b: P; p: P};
type Stroke = {m: P; segs: Seg[]};
type Glyph = Stroke[];

const DEG = Math.PI / 180;
const DOWN = Math.PI / 2, UP = -Math.PI / 2, RIGHT = 0, LEFT = Math.PI;
const dist = (a: P, b: P) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** A polyline stroke; with `corner` > 0 each interior corner is rounded by a quadratic. */
function poly(pts: P[], corner = 0): Stroke {
  const s: Stroke = {m: pts[0], segs: []};
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (corner > 0 && i < pts.length - 1) {
      const prev = pts[i - 1], next = pts[i + 1];
      const r = Math.min(corner, dist(prev, p) / 2, dist(p, next) / 2);
      s.segs.push({k: 'L', p: lerp(p, prev, r / dist(prev, p))});
      s.segs.push({k: 'Q', c: p, p: lerp(p, next, r / dist(p, next))});
    } else s.segs.push({k: 'L', p});
  }
  return s;
}

/**
 * A pen that moves like a hand: straight runs and circular turns, so curves keep real stroke
 * logic (tangent continuity, steady curvature). Heading 0 = +x; positive turns are clockwise on
 * screen (y points down).
 */
class Pen {
  stroke: Stroke;
  constructor(public x: number, public y: number, public h: number) {
    this.stroke = {m: [x, y], segs: []};
  }
  fwd(len: number) {
    this.x += Math.cos(this.h) * len;
    this.y += Math.sin(this.h) * len;
    this.stroke.segs.push({k: 'L', p: [this.x, this.y]});
    return this;
  }
  /** Travel a circular arc of radius r through `deg` degrees (positive = clockwise). */
  arc(r: number, deg: number) {
    const n = Math.max(1, Math.ceil(Math.abs(deg) / 90 - 1e-9));
    const a = (deg * DEG) / n;
    const side = Math.sign(a);
    for (let i = 0; i < n; i++) {
      const cx = this.x + Math.cos(this.h + (side * Math.PI) / 2) * r;
      const cy = this.y + Math.sin(this.h + (side * Math.PI) / 2) * r;
      const k = (4 / 3) * Math.tan(Math.abs(a) / 4) * r;
      const dx = this.x - cx, dy = this.y - cy;
      const p3: P = [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
      const h1 = this.h + a;
      const p1: P = [this.x + Math.cos(this.h) * k, this.y + Math.sin(this.h) * k];
      const p2: P = [p3[0] - Math.cos(h1) * k, p3[1] - Math.sin(h1) * k];
      this.stroke.segs.push({k: 'C', a: p1, b: p2, p: p3});
      [this.x, this.y, this.h] = [p3[0], p3[1], h1];
    }
    return this;
  }
}

/** A circle (or arc of `sweep` degrees) as one stroke, starting at angle a0 in direction dir. */
function ring(cx: number, cy: number, r: number, a0: number, dir: number, sweep = 360): Stroke {
  return new Pen(cx + Math.cos(a0 * DEG) * r, cy + Math.sin(a0 * DEG) * r, a0 * DEG + (dir * Math.PI) / 2).arc(r, dir * sweep).stroke;
}

/**
 * A dot, built as a zero-length "pip" so scaling never stretches it; `settleDots` later turns it
 * into a very short stroke (round caps make it a dot, and it still has a direction to animate).
 */
const dot = (x: number, y: number): Stroke => ({m: [x, y], segs: [{k: 'L', p: [x, y]}]});
const isPip = (s: Stroke) => s.segs.length === 1 && s.segs[0].k === 'L' && s.segs[0].p[0] === s.m[0] && s.segs[0].p[1] === s.m[1];
const settleDots = (g: Glyph): Glyph => g.map((s) => (isPip(s) ? poly([[s.m[0] - 0.8, s.m[1] - 0.8], [s.m[0] + 0.8, s.m[1] + 0.8]]) : s));

function mapStroke(s: Stroke, f: (p: P) => P): Stroke {
  return {
    m: f(s.m),
    segs: s.segs.map((g): Seg => (g.k === 'L' ? {k: 'L', p: f(g.p)} : g.k === 'Q' ? {k: 'Q', c: f(g.c), p: f(g.p)} : {k: 'C', a: f(g.a), b: f(g.b), p: f(g.p)})),
  };
}
const mapGlyph = (g: Glyph, f: (p: P) => P) => g.map((s) => mapStroke(s, f));

/** Points every ~`step` units along a stroke (curve steps set by their control polygon). */
function sampleStroke(s: Stroke, step = 3.5): P[] {
  const out: P[] = [s.m];
  let [x0, y0] = s.m;
  for (const g of s.segs) {
    const [x3, y3] = g.p;
    if (g.k === 'L') {
      const n = Math.max(1, Math.ceil(Math.sqrt((x3 - x0) ** 2 + (y3 - y0) ** 2) / step));
      for (let i = 1; i <= n; i++) out.push([x0 + ((x3 - x0) * i) / n, y0 + ((y3 - y0) * i) / n]);
    } else if (g.k === 'Q') {
      const [cx, cy] = g.c;
      const n = Math.max(1, Math.ceil((Math.sqrt((cx - x0) ** 2 + (cy - y0) ** 2) + Math.sqrt((x3 - cx) ** 2 + (y3 - cy) ** 2)) / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        out.push([u * u * x0 + 2 * u * t * cx + t * t * x3, u * u * y0 + 2 * u * t * cy + t * t * y3]);
      }
    } else {
      const [x1, y1] = g.a, [x2, y2] = g.b;
      const len = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) + Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2) + Math.sqrt((x3 - x2) ** 2 + (y3 - y2) ** 2);
      const n = Math.max(1, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        out.push([a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3]);
      }
    }
    [x0, y0] = g.p;
  }
  return out;
}

const fmt = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return (Object.is(r, -0) ? 0 : r).toString();
};
const pt = (p: P) => `${fmt(p[0])} ${fmt(p[1])}`;
function toPath(s: Stroke): string {
  let d = `M ${pt(s.m)}`;
  for (const g of s.segs) d += g.k === 'L' ? ` L ${pt(g.p)}` : g.k === 'Q' ? ` Q ${pt(g.c)} ${pt(g.p)}` : ` C ${pt(g.a)} ${pt(g.b)} ${pt(g.p)}`;
  return d;
}

function bbox(pts: P[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return {x0, y0, x1, y1, w: x1 - x0, h: y1 - y0};
}
/**
 * Bounding box from end and control points: fast, and close to the true box because pen arcs
 * are split into pieces of at most 90 degrees.
 */
const strokeBox = (s: Stroke) => bbox([s.m, ...s.segs.flatMap((q) => (q.k === 'L' ? [q.p] : q.k === 'Q' ? [q.c, q.p] : [q.a, q.b, q.p]))]);
const strokeLength = (s: Stroke) => {
  const p = sampleStroke(s, 4);
  let l = 0;
  for (let k = 1; k < p.length; k++) l += dist(p[k - 1], p[k]);
  return l;
};
const glyphBox = (g: Glyph) => {
  const bs = g.map(strokeBox);
  const x0 = Math.min(...bs.map((b) => b.x0)), y0 = Math.min(...bs.map((b) => b.y0));
  const x1 = Math.max(...bs.map((b) => b.x1)), y1 = Math.max(...bs.map((b) => b.y1));
  return {x0, y0, x1, y1, w: x1 - x0, h: y1 - y0};
};

/**
 * Scale and centre a glyph into a w x h box centred at (cx, cy), then shear for slant. Scaling is
 * uniform, except that a glyph may be stretched up to `stretch` times along its short side.
 */
function fit(g: Glyph, w: number, h: number, cx: number, cy: number, slant: number, stretch = 1): Glyph {
  const b = glyphBox(g);
  const kx0 = w / Math.max(b.w, 1e-6), ky0 = h / Math.max(b.h, 1e-6);
  const k = Math.min(kx0, ky0);
  const kx = Math.min(kx0, k * stretch), ky = Math.min(ky0, k * stretch);
  const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
  const t = Math.tan(slant * DEG);
  return mapGlyph(g, ([x, y]) => {
    const X = cx + (x - mx) * kx, Y = cy + (y - my) * ky;
    return [X + (cy - Y) * t, Y];
  });
}

/** Mirror a stroke about the vertical axis x = 50. */
const mirrorX = (s: Stroke) => mapStroke(s, ([x, y]) => [100 - x, y]);

/** Order strokes as a hand writes them: higher first, then further left. */
const writingOrder = (g: Glyph) =>
  g
    .map((s) => ({s, b: strokeBox(s)}))
    .sort((a, b) => a.b.y0 - b.b.y0 || a.b.x0 - b.b.x0)
    .map((x) => x.s);

// ---------------------------------------------------------------------------------------------
// Families. Each builds one root glyph or one affix in 0..100 box coordinates.

type Family = {
  style(r: Rng): Omit<ScriptStyle, 'family'>;
  root(r: Rng, s: ScriptStyle): Glyph;
  affix(r: Rng, s: ScriptStyle): Glyph;
  /** Whether separate, non-touching strokes are part of the family's look. */
  loose: boolean;
};

/** Choose k distinct motifs (keeps a language's vocabulary small and so its look coherent). */
const subset = (r: Rng, all: string[], k: number) => r.shuffle([...all]).slice(0, k);

const base = (r: Rng): Omit<ScriptStyle, 'family'> => ({width: 60, slant: 0, curvature: 0, corner: 0, bar: null, grid: 0, symmetry: 0.3, lean: r.next(), motifs: [], radii: [], strokeWidth: 7});

/** Incised: a stave (or two) on a 3-column node grid, with straight cuts at the grid's angles. */
const incised: Family = {
  loose: false,
  style: (r) => ({
    ...base(r),
    width: r.range(44, 56),
    grid: r.pick([4, 5, 5]),
    symmetry: r.range(0.15, 0.45),
    lean: r.pick([0.15, 0.5, 0.85]),
    motifs: ['twig', ...subset(r, ['chevron', 'cross', 'flag', 'lozenge', 'zigzag'], 3)],
    strokeWidth: 6.5,
  }),
  root(r, s) {
    const rows = s.grid, last = rows - 1;
    // Node (column c in 0..2, row k in 0..last); half steps are allowed for short cuts.
    const N = (c: number, k: number): P => [50 + ((c - 1) * s.width) / 2, 12 + (76 * k) / last];
    const has = (m: string) => s.motifs.includes(m);
    const ok = (k: number) => k >= 0 && k <= last;
    // Cuts mostly slant one way in a given script: `lean` is the chance a cut rises.
    const dr = () => (r.chance(s.lean) ? -1 : 1);
    const staves: Glyph = [], cuts: Glyph = [];
    const kind = r.next();
    // (No twin-stave figures: joined pairs of staves read as H, N, M or U.)
    if (kind < 0.15 && (has('lozenge') || has('zigzag'))) {
      // Staveless figures: a lozenge or a zigzag, crossed by one cut.
      if (has('lozenge') && (!has('zigzag') || r.chance(0.5))) {
        const m = r.int(1, last - 1);
        cuts.push(poly([N(1, m - 1), N(2, m), N(1, m + 1), N(0, m), N(1, m - 1)]));
        if (r.chance(0.5)) staves.push(poly([N(1, 0), N(1, last)]));
        else cuts.push(poly([N(0, m - 1), N(2, m + 1)]));
      } else {
        const st = r.pick([0, 2]), k = r.int(0, Math.max(0, last - 3));
        const pts: P[] = [];
        for (let i = 0; i <= Math.min(3, last - k); i++) pts.push(N(i % 2 === 0 ? st : 2 - st, k + i));
        cuts.push(poly(pts));
        staves.push(poly([N(1, 0), N(1, last)]));
      }
    } else {
      // A stave with cuts.
      const c = r.pick([0, 1, 1, 1, 2]);
      const top = r.chance(0.85) ? 0 : 1;
      staves.push(poly([N(c, top), N(c, last)]));
      const sym = c === 1 && r.chance(s.symmetry);
      const want = sym ? 2 : r.int(2, 3); // two or three cuts: one alone is too slight to tell apart
      for (let tries = 0; cuts.length < want && tries < 12; tries++) {
        const side = c === 0 ? 1 : c === 2 ? -1 : r.pick([-1, 1]);
        const reach = c === 1 ? 1 : r.pick([1, 2]);
        const k = r.int(top, last);
        const m = r.pick(s.motifs.filter((x) => x !== 'lozenge' && x !== 'zigzag'));
        const d = dr();
        let pts: P[] | null = null;
        if (m === 'twig' && ok(k + d) && k + d >= top) {
          // Mostly full cuts; sometimes a short tick, or a cut leaving the stave between nodes.
          const t = r.next();
          if (t < 0.22) pts = [N(c, k), N(c + side * reach * 0.5, k + d * 0.5)];
          else if (t < 0.4 && ok(k + 0.5 + d)) pts = [N(c, k + 0.5), N(c + side * reach, k + 0.5 + d)];
          else pts = [N(c, k), N(c + side * reach, k + d)];
        }
        else if (m === 'chevron' && ok(k + 2 * d) && k + 2 * d >= top) pts = [N(c, k), N(c + side * reach, k + d), N(c, k + 2 * d)];
        else if (m === 'cross' && c === 1 && ok(k + d) && k + d >= top) pts = [N(0, k), N(2, k + d)];
        else if (m === 'flag' && ok(k + 2)) pts = [N(c, k), N(c + side * reach, k + 1), N(c + side * reach, k + 2)];
        if (!pts) continue;
        const st = poly(pts);
        cuts.push(st);
        if (sym) cuts.push(mirrorX(st));
      }
    }
    // Staves are cut first, then the cuts from the top down.
    return [...staves, ...writingOrder(cuts)];
  },
  affix: (r) => mark(r, STRAIGHT_MARKS, 0, 0),
};

/** Seal: right-angled strokes on a square grid that interlock like a stamp. */
const seal: Family = {
  loose: false,
  style: (r) => ({
    ...base(r),
    width: r.range(62, 72),
    grid: r.pick([4, 5]),
    corner: r.pick([0, 4, 8]),
    symmetry: r.range(0.2, 0.5),
    motifs: subset(r, ['cap', 'bracket', 'cup', 'corner', 'step'], 3),
    strokeWidth: 7.5,
  }),
  root(r, s) {
    const n = s.grid, m = n - 1;
    const x0 = 50 - s.width / 2, cw = s.width / m, ch = 72 / m;
    const N = ([i, j]: [number, number]): P => [x0 + i * cw, 14 + j * ch];
    type Q = [number, number];
    const used = new Set<number>();
    const nodes: Q[] = [];
    const paths: Q[][] = [];
    /** A unit grid edge as a number: its lower/left node index, times 2, plus 1 if vertical. */
    const edgeKey = (a: Q, b: Q) => {
      const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a];
      return (p[1] * n + p[0]) * 2 + (q[1] !== p[1] ? 1 : 0);
    };
    /** Commit an orthogonal node path if none of its unit edges is already drawn. */
    const commit = (path: Q[], dry = false) => {
      const es: number[] = [];
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]];
        const steps = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
        for (let k = 0; k < steps; k++) es.push(edgeKey([a[0] + dx * k, a[1] + dy * k], [a[0] + dx * (k + 1), a[1] + dy * (k + 1)]));
      }
      if (es.some((e) => used.has(e)) || new Set(es).size !== es.length) return false;
      if (dry) return true;
      es.forEach((e) => used.add(e));
      nodes.push(...path);
      paths.push(path);
      return true;
    };
    const flip = (p: Q[]) => p.map(([i, j]) => [m - i, j] as Q);
    const sym = r.chance(s.symmetry);
    // An enclosing figure from this script's motif set starts most glyphs.
    if (r.chance(0.45)) {
      const h = r.int(1, m - 1);
      const frames: Record<string, Q[][]> = {
        cap: [[[0, m], [0, 0], [m, 0], [m, m]]],
        cup: [[[0, 0], [0, m], [m, m], [m, 0]]],
        bracket: sym ? [] : [[[m, 0], [0, 0], [0, m], [m, m]], [[0, 0], [m, 0], [m, m], [0, m]]],
        corner: sym ? [] : [[[0, 0], [0, m], [m, m]], [[0, 0], [m, 0], [m, m]], [[0, m], [0, 0], [m, 0]]],
        step: sym ? [] : [[[0, 0], [h, 0], [h, m], [m, m]], [[0, m], [0, h], [m, h], [m, 0]]],
      };
      const opts = s.motifs.flatMap((k) => frames[k]);
      if (opts.length) commit(r.pick(opts));
    }
    const want = r.int(2, 4);
    for (let tries = 0; paths.length < want && tries < 40; tries++) {
      const start: Q = nodes.length ? r.pick(nodes) : [r.int(0, m), r.int(0, m)];
      let cur = start;
      let dir = r.int(0, 3);
      const path: Q[] = [cur];
      const segs = r.int(2, 3);
      for (let k = 0; k < segs; k++) {
        const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir];
        const room = dx > 0 ? m - cur[0] : dx < 0 ? cur[0] : dy > 0 ? m - cur[1] : cur[1];
        if (room < 1) break;
        const len = r.int(1, room);
        cur = [cur[0] + dx * len, cur[1] + dy * len];
        path.push(cur);
        dir = (dir + r.pick([1, 3])) % 4;
      }
      if (path.length < 2) continue;
      if (sym) {
        const mp = flip(path);
        const self = mp.every((q, i) => q[0] === path[i][0] && q[1] === path[i][1]);
        if (self) commit(path);
        else if (paths.length + 2 <= 4 && commit(path, true) && !mp.some((q, i) => q[0] === path[i][0] && q[1] === path[i][1] && i > 0)) {
          if (commit(path)) {
            if (!commit(mp)) {
              // Undo: the mirrored half would overlap; drop both.
              const p = paths.pop()!;
              for (let i = 1; i < p.length; i++) {
                const [a, b] = [p[i - 1], p[i]];
                const steps = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
                const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
                for (let k = 0; k < steps; k++) used.delete(edgeKey([a[0] + dx * k, a[1] + dy * k], [a[0] + dx * (k + 1), a[1] + dy * (k + 1)]));
              }
              nodes.length -= p.length;
            }
          }
        }
      } else commit(path);
    }
    return writingOrder(paths.map((p) => poly(p.map(N), s.corner)));
  },
  affix: (r, s) => mark(r, STRAIGHT_MARKS, s.corner * 0.5, 0),
};

/**
 * Hanging: drops, swags and tails hung from a headline that is written last. Some languages stand
 * the same forms on a ground line instead (the glyph is built hanging, then flipped).
 */
const hanging: Family = {
  loose: false,
  style: (r) => {
    const top = r.chance(0.65);
    return {
      ...base(r),
      width: r.range(64, 74),
      bar: top ? r.range(18, 23) : r.range(77, 82),
      curvature: 0.7,
      lean: r.range(0.3, 0.9),
      motifs: ['drop', ...subset(r, ['swag', 'tail', 'lobe', 'fork'], 2), r.pick(['curl', 'loop', 'foot', 'plain'])],
      strokeWidth: 7,
    };
  },
  root(r, s) {
    const top = (s.bar ?? 22) < 50;
    const by = top ? s.bar! : 100 - s.bar!; // build hanging, flip afterwards for ground-line scripts
    const L = 50 - s.width / 2, R = 50 + s.width / 2;
    const room = 88 - by;
    const slots = [L + 7, L + s.width * 0.37, L + s.width * 0.63, R - 7];
    const free = new Set([0, 1, 2, 3]);
    const terminal = s.motifs[s.motifs.length - 1];
    const body: Glyph = [];
    const takeSlot = (cands: number[]) => {
      const c = cands.filter((i) => free.has(i));
      if (!c.length) return -1;
      const i = r.pick(c);
      free.delete(i);
      return i;
    };
    const n = r.int(2, 3); // a substantial body: two or three hanging strokes
    for (let tries = 0; body.length < n && tries < 10; tries++) {
      const m = r.pick(s.motifs.slice(0, -1));
      const deep = body.length === 0; // the first form reaches the bottom, so glyphs share a height
      if (m === 'drop') {
        const i = takeSlot([0, 1, 2, 3]);
        if (i < 0) continue;
        const x = slots[i];
        const depth = room * (deep ? r.pick([0.85, 1]) : r.pick([0.5, 0.75, 1]));
        const curl = terminal !== 'plain' && r.chance(s.lean);
        const outward = x < 50 ? -1 : 1;
        if (!curl) body.push(poly([[x, by], [x, by + depth]]));
        else if (terminal === 'curl') body.push(new Pen(x, by, DOWN).fwd(depth - 9).arc(7, outward * 160).stroke);
        else if (terminal === 'loop') body.push(new Pen(x, by, DOWN).fwd(depth - 14).arc(6.5, -outward * 300).stroke);
        else body.push(poly([[x, by], [x, by + depth], [x - outward * 14, by + depth]], 4));
      } else if (m === 'swag') {
        const a = takeSlot([0, 1, 2]);
        if (a < 0) continue;
        const b = [a + 1, a + 2, a + 3].filter((j) => j <= 3 && free.has(j));
        if (!b.length) {
          free.add(a);
          continue;
        }
        const j = r.pick(b);
        free.delete(j);
        const xa = slots[a], xb = slots[j];
        const d = Math.min(room, Math.max(deep ? room * 0.8 : 0, (xb - xa) * r.pick([0.7, 1, 1.4]))) * 1.33;
        body.push({m: [xa, by], segs: [{k: 'C', a: [xa, by + d], b: [xb, by + d], p: [xb, by]}]});
      } else if (m === 'tail') {
        const i = takeSlot([0, 1, 2]);
        if (i < 0) continue;
        const rr = room * 0.3;
        body.push(new Pen(slots[i], by, DOWN).arc(rr, -50).arc(rr, 100 + r.range(0, 40)).stroke);
      } else if (m === 'lobe') {
        // A closed teardrop hung from one point of the headline.
        const i = takeSlot([1, 2]);
        if (i < 0) continue;
        const x = slots[i], d = room * (deep ? 0.85 : r.pick([0.55, 0.8]));
        const w = s.width * 0.22 * (r.chance(0.5) ? 1 : -1);
        body.push({m: [x, by], segs: [{k: 'C', a: [x - w * 1.4, by + d * 0.8], b: [x - w * 0.6, by + d * 1.3], p: [x, by + d]}, {k: 'C', a: [x + w * 0.6, by + d * 1.3 - d * 0.6], b: [x + w * 0.2, by + d * 0.4], p: [x, by]}]});
      } else if (m === 'fork') {
        // A drop that splits: a second stroke branches off it diagonally.
        const i = takeSlot([1, 2]);
        if (i < 0) continue;
        const x = slots[i], d = room * (deep ? 1 : r.pick([0.75, 1]));
        body.push(poly([[x, by], [x, by + d]]));
        const dir = r.chance(0.5) ? 1 : -1, y = by + d * r.pick([0.35, 0.55]);
        body.push(poly([[x, y], [x + dir * s.width * 0.3, y + s.width * 0.3]]));
      }
    }
    // Occasionally a short mark rises above the headline.
    if (body.length === 2 && r.chance(0.25)) {
      const x = r.pick(slots.slice(1, 3));
      body.push(new Pen(x, by, UP - 0.4).fwd(5).arc(6, 100).stroke);
    }
    // Every body stroke has real size, and together they carry the glyph.
    const lens = body.map((st) => strokeLength(st));
    if (body.length < 2 || lens.filter((l) => l >= 22).length < 2 || lens.reduce((a, b) => a + b, 0) < 75) return [];
    const g = [...writingOrder(body), poly([[L, by], [R, by]])];
    return top ? g : mapGlyph(g, ([x, y]) => [x, 100 - y]);
  },
  affix(r, s) {
    // A short length of headline with a small mark, so affixes join the line like the roots.
    const top = (s.bar ?? 22) < 50;
    const by = top ? s.bar! : 100 - s.bar!;
    const side = r.chance(0.5) ? 1 : -1;
    let g: Glyph;
    switch (r.int(0, 7)) {
      case 0: // drop with a curl
        g = [new Pen(50, by, DOWN).fwd(12).arc(6, side * 160).stroke];
        break;
      case 1: // short drop
        g = [poly([[50, by], [50, by + 24]])];
        break;
      case 2: // small swag
        g = [{m: [40, by], segs: [{k: 'C', a: [40, by + 22], b: [60, by + 22], p: [60, by]}]}];
        break;
      case 3: // hook rising above the line
        g = [new Pen(50, by, UP - 0.3 * side).fwd(5).arc(6, side * 110).stroke];
        break;
      case 4: // slanting tail
        g = [poly([[50 - side * 6, by], [50 + side * 8, by + 22]])];
        break;
      case 5: // dot under the line
        g = [dot(50, by + 14)];
        break;
      case 6: // drop with a small loop
        g = [new Pen(50, by, DOWN).fwd(8).arc(5, side * 300).stroke];
        break;
      default: // tick above the line
        g = [poly([[50, by], [50 + side * 8, by - 12]])];
    }
    g.push(poly([[36, by], [64, by]]));
    return top ? g : mapGlyph(g, ([x, y]) => [x, 100 - y]);
  },
};

/**
 * Looped: one long pen line made only of straight runs and quarter, half and three-quarter
 * turns, so every glyph shares the same geometry; plus one short secondary mark. Slanted.
 */
const looped: Family = {
  loose: true,
  style: (r) => {
    const r1 = r.range(5, 7);
    return {
      ...base(r),
      width: r.range(50, 60),
      slant: r.range(8, 16),
      curvature: 1,
      lean: r.range(0.35, 0.8),
      motifs: [r.pick(['dot', 'bar']), r.pick(['tick', 'cap', 'dot'])],
      strokeWidth: 6,
      radii: [r1, r1 * r.range(1.8, 2.6)],
    };
  },
  root(r, s) {
    const [r1, r2] = s.radii;
    const p = new Pen(0, 0, r.pick([DOWN, RIGHT, UP, DOWN]));
    const ops = r.int(3, 5);
    let loops = 0, lastFwd = false;
    for (let i = 0; i < ops; i++) {
      const t = r.next();
      const dir = r.chance(0.5) ? 1 : -1;
      if (t < s.lean * 0.45 && loops === 0 && i > 0) {
        p.arc(r1, dir * 270);
        loops++;
        lastFwd = false;
      } else if (t < 0.72 || lastFwd) {
        p.arc(r.pick([r1, r2, r2]), dir * r.pick([90, 180, 180]));
        lastFwd = false;
      } else {
        p.fwd(r.pick([r2, r2 * 2]));
        lastFwd = true;
      }
    }
    const main = p.stroke;
    const pts = sampleStroke(main);
    const b = bbox(pts);
    if (b.w / Math.max(b.h, 1) > 1.8 || b.h / Math.max(b.w, 1) > 3) return [];
    const g: Glyph = [main];
    // One secondary mark from this language's two habits.
    const m = r.pick(s.motifs);
    const mid = pts[Math.floor(pts.length * r.range(0.3, 0.7))];
    const gap = Math.max(b.w, b.h) * 0.22;
    if (m === 'dot') g.push(dot(r.chance(0.5) ? mid[0] : (b.x0 + b.x1) / 2, r.chance(0.7) ? b.y0 - gap : b.y1 + gap));
    else if (m === 'bar') g.push(poly([[mid[0] - gap, mid[1] + gap * 0.3], [mid[0] + gap, mid[1] - gap * 0.3]]));
    else if (m === 'tick') g.push(poly([[b.x1 + gap * 0.3, b.y0 - gap * 0.2], [b.x1 + gap * 0.8, b.y0 - gap * 1.2]]));
    else g.push(new Pen((b.x0 + b.x1) / 2 - gap, b.y0 - gap * 0.6, UP + 0.3).arc(gap, 120).stroke);
    return fit(g, s.width, 72, 50, 50, s.slant);
  },
  affix: (r, s) => mark(r, CURVED_MARKS, 0, s.slant),
};

/** Brush: two or three separate rounded strokes from a small vocabulary, composed in a square. */
const BRUSH: Record<string, (r: Rng, hook: boolean) => Stroke> = {
  arch: (r, hook) => {
    const p = new Pen(0, 30, UP).fwd(r.range(8, 20)).arc(15, 180).fwd(r.range(14, 26));
    if (hook) p.arc(4, 150);
    return p.stroke;
  },
  cup: (r) => new Pen(0, 0, DOWN).fwd(r.range(10, 18)).arc(15, -180).fwd(r.range(4, 10)).stroke,
  crescent: (r) => new Pen(30, 0, LEFT + 0.2).arc(18, -r.range(190, 230)).stroke,
  sweep: (r, hook) => {
    const p = new Pen(30, 0, DOWN + 0.35).arc(r.range(40, 60), 45);
    if (hook) p.arc(4, -150);
    return p.stroke;
  },
  stem: (r, hook) => {
    const p = new Pen(0, 0, DOWN).fwd(r.range(34, 44));
    if (hook) p.arc(5, r.chance(0.5) ? 150 : -150);
    return p.stroke;
  },
  wave: () => new Pen(0, 0, -0.5).arc(16, 60).arc(16, -120).arc(16, 60).stroke,
  bar: (r, hook) => {
    const p = new Pen(0, 0, -0.1).arc(90, 14);
    if (hook) p.arc(4, 140);
    return p.stroke;
  },
  coil: (r) => new Pen(0, 0, RIGHT).arc(12, 270).arc(6, 180).stroke,
};
type Slot = [number, number, number, number];
const brush: Family = {
  loose: false,
  style: (r) => ({
    ...base(r),
    width: r.range(66, 74),
    slant: r.range(-2, 4),
    curvature: 0.8,
    lean: r.range(0.25, 0.6),
    motifs: subset(r, Object.keys(BRUSH), 5),
    strokeWidth: 7.5,
  }),
  root(r, s) {
    // Component slots overlap, so the strokes meet and cross like parts of one figure.
    const layouts: Slot[][] = [
      [[0, 0, 100, 100], [25, 25, 75, 75]],
      [[0, 0, 100, 56], [0, 40, 100, 100]],
      [[0, 0, 58, 100], [42, 0, 100, 100]],
      [[0, 0, 48, 100], [36, 0, 100, 56], [36, 44, 100, 100]],
      [[0, 0, 100, 48], [0, 36, 56, 100], [44, 36, 100, 100]],
      [[0, 0, 100, 100], [0, 42, 100, 58]],
    ];
    const lay = r.pick([...layouts, layouts[3], layouts[4]]);
    const g: Glyph = [];
    for (const [ax, ay, bx, by] of lay) {
      const st = BRUSH[r.pick(s.motifs)](r, r.chance(s.lean));
      g.push(fit([st], bx - ax, by - ay, (ax + bx) / 2, (ay + by) / 2, 0, 1.4)[0]);
    }
    // Sometimes a dot, in the emptiest corner.
    if (g.length < 3 && r.chance(0.3)) {
      const pts = g.flatMap((x) => sampleStroke(x, 4));
      const corners: P[] = [[12, 12], [88, 12], [12, 88], [88, 88], [50, 8]];
      const far = corners.map((c) => ({c, d: Math.min(...pts.map((q) => dist(q, c)))})).sort((a, b) => b.d - a.d)[0];
      if (far.d > 18) g.push(dot(...far.c));
    }
    return fit(writingOrder(g), s.width, 74, 50, 50, s.slant);
  },
  affix: (r, s) => mark(r, CURVED_MARKS, 0, s.slant),
};

/**
 * Orbital: a compass-drawn ring or arc of one radius per script, a ruled spine that gives the
 * glyph its height, and sometimes one more mark (a crossbar, a spoke, a dot or a small bulb).
 */
const orbital: Family = {
  loose: false,
  style: (r) => ({
    ...base(r),
    width: r.range(58, 68),
    curvature: 0.6,
    lean: r.next(),
    motifs: ['ring', ...subset(r, ['half', 'three-quarter'], r.int(1, 2)), 'stem', ...subset(r, ['tangent', 'rule', 'spoke', 'dot', 'bulb', 'twin'], 3)],
    strokeWidth: 6.5,
  }),
  root(r, s) {
    // Two compass settings per script: a large ring and a small one (0.7x).
    const R = (17 + s.lean * 5) * (r.chance(0.4) ? 0.7 : 1);
    const top = 12, bot = 88;
    const has = (m: string) => s.motifs.includes(m);
    const start = s.lean > 0.5 ? -90 : 180; // every ring in a script starts at the same place
    const pos = r.pick(['top', 'mid', 'bot']);
    const cy = pos === 'top' ? top + R : pos === 'bot' ? bot - R : 50;
    const cx = 50;
    const kind = r.pick(['ring', 'half', 'three-quarter'].filter(has));
    const open = r.pick([0, 90, 180, 270]); // direction of the arc's mouth (0 = right, 90 = down)
    const gap = kind === 'ring' ? 0 : kind === 'half' ? 90 : 45; // half-width of the mouth
    /** Does the arc cover the direction `a` (degrees)? */
    const covers = (a: number) => gap === 0 || Math.abs((((a - open) % 360) + 540) % 360 - 180) > gap + 1;
    const arc = kind === 'ring' ? ring(cx, cy, R, start, 1) : ring(cx, cy, R, open + gap, 1, 360 - 2 * gap);
    const lines: Stroke[] = [];
    // The spine: down from a top ring, up from a bottom ring, or through a middle one.
    const far = pos === 'bot' ? top : bot;
    const away = pos === 'bot' ? 270 : 90;
    let spineX = cx, spineEnd: P;
    const t = r.next();
    if (pos !== 'mid' && has('tangent') && t < 0.3) {
      // A spine tangent to the ring's side.
      const side = r.pick([0, 180].filter(covers));
      if (side === undefined) return [];
      spineX = cx + (side === 0 ? R : -R);
      lines.push(poly([[spineX, cy], [spineX, far]]));
    } else if (t < 0.55) {
      // A spine cutting the ring off-centre, as a chord, running on to the far edge.
      const side = r.chance(0.5) ? 1 : -1;
      spineX = cx + (side * R) / 2;
      // The chord meets the circle at 60 degrees either side of the horizontal.
      const hits = [-1, 1].map((k) => ({y: cy + k * R * 0.866, a: (Math.atan2(k * 0.866, side * 0.5) / DEG + 360) % 360}));
      const ys = hits.filter((h) => covers(h.a)).map((h) => h.y);
      if (!ys.length) return [];
      const from = pos === 'mid' ? top : pos === 'top' ? Math.min(...ys) : Math.max(...ys);
      lines.push(poly([[spineX, from], [spineX, pos === 'mid' ? bot : far]]));
    } else if (pos === 'mid') {
      lines.push(poly([[cx, top], [cx, bot]]));
    } else {
      const from = covers(away) ? cy + (away === 90 ? R : -R) : cy - (away === 90 ? R : -R);
      lines.push(poly([[cx, from], [cx, far]]));
    }
    spineEnd = [spineX, far];
    // One more mark, sometimes.
    const extras: Stroke[] = [];
    const nExtra = r.pick([1, 1, 2]);
    let endTaken = false; // only one terminal (twin arc or bulb) per spine
    const pool = r.shuffle(s.motifs.filter((x) => ['rule', 'spoke', 'dot', 'bulb', 'twin'].includes(x)));
    for (const m of pool.slice(0, nExtra)) {
      if (m === 'rule') {
        const y = pos === 'mid' ? r.pick([top + 6, bot - 6]) : (cy + far) / 2 + (far > cy ? 8 : -8);
        const w = R * r.pick([0.9, 1.3]);
        lines.push(poly([[spineX - w, y], [spineX + w, y]]));
      } else if (m === 'spoke') {
        const a = r.pick([45, 135, 225, 315].filter(covers));
        if (a !== undefined) {
          const ux = Math.cos(a * DEG), uy = Math.sin(a * DEG), len = r.range(14, 20);
          lines.push(poly([[cx + ux * R, cy + uy * R], [cx + ux * (R + len), cy + uy * (R + len)]]));
        }
      } else if (m === 'twin' && pos !== 'mid' && !endTaken) {
        endTaken = true;
        // A second, smaller arc at the far end of the spine; the spine runs into its mouth or
        // stops at its rim.
        const R2 = R * 0.75, down = far > cy;
        const c2y = far + (down ? -R2 : R2);
        const open2 = r.pick([0, 90, 180, 270]);
        const facing = down ? 270 : 90;
        const covered = Math.abs((((facing - open2) % 360) + 540) % 360 - 180) > 91;
        const endY = covered ? c2y + (down ? -R2 : R2) : c2y;
        lines[0] = poly([[spineX, lines[0].m[1]], [spineX, endY]]);
        extras.push(ring(spineX, c2y, R2, open2 + 90, 1, 180));
      } else if (m === 'dot' && kind !== 'half') extras.push(dot(cx, cy));
      else if (m === 'bulb' && pos !== 'mid' && !endTaken) {
        endTaken = true;
        const rb = R * 0.42;
        const by = spineEnd[1] + (far > cy ? -rb : rb);
        lines[0] = poly([[spineX, lines[0].m[1]], [spineX, by + (far > cy ? -rb : rb)]]);
        extras.push(ring(spineX, by, rb, start, 1));
      }
    }
    // Ruled lines set out the figure, then the compass work, then dots.
    const g = [...lines, arc, ...extras];
    // Centre horizontally (a tangent spine shifts the figure sideways).
    const b = glyphBox(g);
    const dx = 50 - (b.x0 + b.x1) / 2;
    return mapGlyph(g, ([x, y]) => [x + dx, y]);
  },
  affix: (r) => mark(r, r.chance(0.5) ? CURVED_MARKS : STRAIGHT_MARKS, 0, 0),
};

// ---------------------------------------------------------------------------------------------
// Affix marks: small diacritic-like shapes, drawn in a unit box, then turned or flipped at random
// and set about 26 units across in the middle of the glyph box. Straight-stroke scripts use the
// straight set, curved scripts the curved set.

type Mark = (r: Rng) => Glyph;
const STRAIGHT_MARKS: Mark[] = [
  () => [poly([[0, 1], [0.5, 0], [1, 1]])], // caret
  () => [poly([[0, 0], [1, 0], [1, 0.7]])], // corner
  () => [poly([[0, 0], [0.3, 1]]), poly([[0.7, 0], [1, 1]])], // twin strokes
  () => [poly([[0, 0], [0.55, 0.5], [0, 1]]), dot(1, 0.5)], // angle and dot
  () => [poly([[0, 0], [1, 1]]), dot(1, 0.1)], // slash and dot
  () => [poly([[0, 0.2], [1, 0.2]]), poly([[0.5, 0.2], [0.5, 1]])], // stake
  () => [poly([[0, 0], [0, 1], [1, 0.4]])], // flag
  () => [poly([[0, 0.6], [0.5, 0], [1, 0.6]]), poly([[0.5, 0.45], [0.5, 1]])], // arrowhead
];
const CURVED_MARKS: Mark[] = [
  () => [new Pen(0, 0.5, -0.6).arc(0.5, 70).arc(0.5, -70).stroke], // tilde
  () => [new Pen(0, 0, DOWN).arc(0.5, -180).stroke], // cup
  () => [new Pen(0, 0, DOWN).fwd(0.6).arc(0.3, -180).stroke], // hook
  () => [new Pen(0, 0, RIGHT).arc(0.35, 300).stroke], // curl
  () => [new Pen(0, 0, DOWN).arc(0.5, -180).stroke, dot(0.5, -0.6)], // cup and dot
  () => [dot(0, 0), dot(1, 0)], // two dots
  () => [new Pen(0, 0, -0.4).arc(0.6, 120).stroke, dot(0.6, 0.9)], // arc and dot
  () => [new Pen(0, 1, UP).fwd(0.5).arc(0.3, 200).stroke], // crook
];

function mark(r: Rng, set: Mark[], corner: number, slant: number): Glyph {
  let g = r.pick(set)(r);
  const rot = r.int(0, 3), flip = r.chance(0.5);
  g = mapGlyph(g, ([x, y]) => {
    let [u, v] = flip ? [-x, y] : [x, y];
    for (let k = 0; k < rot; k++) [u, v] = [-v, u];
    return [u, v];
  });
  g = fit(g, 26, 26, 50, 50, slant);
  // Round straight corners by re-tracing polylines at box scale (corner radius in box units).
  if (corner > 0) g = g.map((st) => (st.segs.every((q) => q.k === 'L') && st.segs.length > 1 ? poly([st.m, ...st.segs.map((q) => q.p)], corner) : st));
  return g;
}

const FAMILIES: Record<ScriptFamily, Family> = {incised, seal, hanging, looped, brush, orbital};
const FAMILY_NAMES = Object.keys(FAMILIES) as ScriptFamily[];

// ---------------------------------------------------------------------------------------------
// Quality control: point samples, a tolerance mask, dissimilarity and Latin look-alikes.

const GRID = 50; // occupancy cells per side over the 0..100 box (2 units each), for `inspect`
const CELL = 100 / GRID;
const CG = 25; // comparison cells per side (4 units each): coarse enough to be fast
const CCELL = 100 / CG;
/**
 * How far ink may stray and still count as "the same ink". Coverage is graded, not all-or-none,
 * so a stroke shifted by a few units is nearly the same glyph rather than a cliff-edge different
 * one: ink within 5 units of the other glyph's ink costs nothing, within 9 costs 0.4, within 13
 * costs 0.8, further away costs 1.
 */
type Profile = {offsets: Int8Array; levels: Uint8Array; penalty: Float32Array};
function profile(bands: [radius: number, penalty: number][]): Profile {
  // bands run from the nearest (cheapest) to the furthest; level k+1 marks band k from the far end
  const R = bands[bands.length - 1][0] / CCELL, c = Math.ceil(R);
  const offs: number[] = [], levels: number[] = [];
  for (let dj = -c; dj <= c; dj++)
    for (let di = -c; di <= c; di++) {
      const d = Math.sqrt(di * di + dj * dj) * CCELL;
      const band = bands.findIndex(([r]) => d <= r);
      if (band < 0) continue;
      offs.push(di, dj);
      levels.push(bands.length - band);
    }
  const penalty = new Float32Array(bands.length + 1);
  penalty[0] = 1;
  bands.forEach(([, pen], k) => (penalty[bands.length - k] = pen));
  return {offsets: Int8Array.from(offs), levels: Uint8Array.from(levels), penalty};
}
const GLYPH_PROFILE = profile([[5, 0], [9, 0.4], [13, 0.8]]);
/** Letters are recognised loosely: any ink within 9 units counts as matching a letter's. */
const LATIN_PROFILE = profile([[9, 0]]);

/**
 * A glyph prepared for comparison: the grid cells of its (sparse) ink points, the same cells
 * mirrored left-right, and (built on first use) a coverage mask grading every cell by how near
 * it is to the glyph's ink.
 */
type Sampled = {cells: Int32Array; mirror: Int32Array; w: number; prof: Profile; mask: Uint8Array | null};

const cellOf = (v: number) => Math.min(GRID - 1, Math.max(0, Math.floor(v / CELL)));
const ccellOf = (v: number) => Math.min(CG - 1, Math.max(0, Math.floor(v / CCELL)));

/**
 * Index every other ink sample (about 7 units apart) by grid cell, as is and mirrored, and note
 * how much ink each kept sample stands for (`w`, in box units).
 */
function sampled(pts: P[], prof = GLYPH_PROFILE, jump = 5): Sampled {
  const n = Math.ceil(pts.length / 2);
  let ink = 0;
  for (let k = 1; k < pts.length; k++) {
    const d = dist(pts[k - 1], pts[k]);
    if (d < jump) ink += d; // larger steps are jumps between strokes
  }
  const cells = new Int32Array(n), mirror = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    const [x, y] = pts[k * 2];
    const cj = ccellOf(y);
    cells[k] = cj * CG + ccellOf(x);
    mirror[k] = cj * CG + ccellOf(100 - x);
  }
  return {cells, mirror, w: Math.max(ink, 1) / n, prof, mask: null};
}

/** The coverage mask: for every cell, the nearest band of this glyph's ink it lies in. */
function maskOf(s: Sampled): Uint8Array {
  if (s.mask) return s.mask;
  const m = new Uint8Array(CG * CG), {offsets, levels} = s.prof;
  for (let k = 0; k < s.cells.length; k++) {
    const ci = s.cells[k] % CG, cj = (s.cells[k] - ci) / CG;
    for (let q = 0; q < levels.length; q++) {
      const i = ci + offsets[2 * q], j = cj + offsets[2 * q + 1];
      if (i >= 0 && j >= 0 && i < CG && j < CG && m[j * CG + i] < levels[q]) m[j * CG + i] = levels[q];
    }
  }
  return (s.mask = m);
}

/** How many of the given ink samples another glyph's mask fails to cover (graded by distance). */
function unmatched(cells: Int32Array, mask: Uint8Array, penalty: Float32Array) {
  let n = 0;
  for (let k = 0; k < cells.length; k++) n += penalty[mask[cells[k]]];
  return n;
}

/**
 * Dissimilarity: the length of ink (in box units, graded by distance) that one glyph has and the
 * other lacks, in the worse direction. It is absolute, not a share: ink the two glyphs share (a
 * headline, a stave) counts for nothing, and neither does a mere dot or flick, so a glyph is only
 * distinct when a substantial stroke differs. With `mirrored`, B is compared flipped left-right.
 */
function dissim(a: Sampled, b: Sampled, mirrored = false) {
  return Math.max(a.w * unmatched(mirrored ? a.mirror : a.cells, maskOf(b), b.prof.penalty), b.w * unmatched(mirrored ? b.mirror : b.cells, maskOf(a), a.prof.penalty));
}

/**
 * Normalise points into an 80-unit square around (50, 50) for shape-only comparison. Each axis is
 * stretched independently, so a narrow "N" still matches a wide one, unless the shape is very
 * thin along one axis (a lone stave), which is scaled uniformly.
 */
function normalise(pts: P[]): P[] {
  const b = bbox(pts);
  const big = Math.max(b.w, b.h, 1e-6);
  const kx = 80 / (b.w > big * 0.3 ? b.w : big), ky = 80 / (b.h > big * 0.3 ? b.h : big);
  const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
  return pts.map(([x, y]) => [50 + (x - mx) * kx, 50 + (y - my) * ky]);
}

function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 10): P[] {
  return Array.from({length: n + 1}, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as P;
  });
}

/**
 * Latin letters, digits and a few common symbols as rough skeletons on a 6 x 10 grid (curves as
 * point runs; some letters also in angular form). A glyph whose normalised shape nearly matches
 * one is rejected: players should never read an invented glyph as "an E".
 */
const LATIN: P[][][] = [
  [[[0, 10], [3, 0], [6, 10]], [[1.2, 6], [4.8, 6]]], // A
  [[[0, 0], [0, 10]], [[0, 0], [3.5, 0], ...arcPts(3.5, 2.5, 2.5, 2.5, -90, 90), [0, 5]], [[0, 5], [3.5, 5], ...arcPts(3.5, 7.5, 2.5, 2.5, -90, 90), [0, 10]]], // B
  [[[0, 0], [0, 10]], [[0, 0], [5, 2.5], [0, 5], [5, 7.5], [0, 10]]], // B, angular
  [arcPts(5, 5, 5, 5, -50, -310, 16)], // C
  [[[0, 0], [0, 10]], [[0, 0], [2, 0], ...arcPts(2, 5, 4, 5, -90, 90), [0, 10]]], // D
  [[[0, 0], [0, 10]], [[0, 0], [6, 5], [0, 10]]], // D, angular
  [[[6, 0], [0, 0], [0, 10], [6, 10]], [[0, 5], [5, 5]]], // E
  [[[6, 0], [0, 0], [0, 10]], [[0, 5], [5, 5]]], // F
  [[[0, 0], [0, 10]], [[0, 0], [6, 2]], [[0, 5], [6, 7]]], // F, angular
  [[...arcPts(5, 5, 5, 5, -50, -360, 16), [5, 5]]], // G
  [[[0, 0], [0, 10]], [[6, 0], [6, 10]], [[0, 5], [6, 5]]], // H
  [[[3, 0], [3, 10]]], // I, l, 1
  [[[5, 0], [5, 7], ...arcPts(2.5, 7, 2.5, 3, 0, 180)]], // J
  [[[0, 0], [0, 10]], [[6, 0], [0, 5], [6, 10]]], // K
  [[[0, 0], [0, 10], [6, 10]]], // L
  [[[0, 10], [0, 0], [3, 6], [6, 0], [6, 10]]], // M
  [[[0, 10], [0, 0], [6, 10], [6, 0]]], // N
  [arcPts(5, 5, 4, 5, 0, 360, 20)], // O, 0
  [[[0, 10], [0, 0], [3, 0], ...arcPts(3, 2.75, 3, 2.75, -90, 90), [0, 5.5]]], // P
  [[[0, 10], [0, 0]], [[0, 0], [6, 3], [0, 6]]], // P, angular
  [[[0, 10], [0, 0], [3, 0], ...arcPts(3, 2.75, 3, 2.75, -90, 90), [0, 5.5]], [[2.5, 5.5], [6, 10]]], // R
  [[[0, 10], [0, 0]], [[0, 0], [6, 3], [0, 6], [6, 10]]], // R, angular
  [[...arcPts(3, 2.5, 3, 2.5, -20, -270, 10), ...arcPts(3, 7.5, 3, 2.5, -90, 160, 10)]], // S
  [[[0, 0], [6, 0]], [[3, 0], [3, 10]]], // T
  [[[0, 0], [0, 7], ...arcPts(3, 7, 3, 3, 180, 0), [6, 0]]], // U
  [[[0, 0], [3, 10], [6, 0]]], // V
  [[[0, 0], [1.5, 10], [3, 3], [4.5, 10], [6, 0]]], // W
  [[[0, 0], [6, 10]], [[6, 0], [0, 10]]], // X
  [[[0, 0], [3, 5], [6, 0]], [[3, 5], [3, 10]]], // Y
  [[[0, 0], [6, 0], [0, 10], [6, 10]]], // Z
  [[[1, 2], [3, 0], [3, 10]]], // 1
  [[...arcPts(3, 3, 3, 3, 200, 360, 8), [0, 10], [6, 10]]], // 2
  [[...arcPts(3, 2.5, 3, 2.5, 200, 450, 10), ...arcPts(3, 7.5, 3, 2.5, -90, 160, 10)]], // 3
  [[[4, 10], [4, 0], [0, 7], [6, 7]]], // 4
  [[[6, 0], [0, 0], [0, 4.5], ...arcPts(3, 7, 3, 3, -120, 150, 10)]], // 5
  [[...arcPts(4, 4, 4, 4, -60, -180, 6), ...arcPts(3, 7, 3, 3, 180, -180, 14)]], // 6
  [[[0, 0], [6, 0], [2, 10]]], // 7
  [arcPts(3, 2.5, 2.5, 2.5, 90, 450, 12), arcPts(3, 7.5, 3, 2.5, -90, 270, 12)], // 8
  [[...arcPts(3, 3, 3, 3, 0, 360, 14), ...arcPts(2, 6, 4, 4, 0, 120, 6)]], // 9
  [[[3, 0], [3, 10]], [[0, 5], [6, 5]]], // +
  [[[0, 3.5], [6, 3.5]], [[0, 6.5], [6, 6.5]]], // =
  [[[0, 0], [0, 10]], arcPts(3, 7, 3, 3, 0, 360, 14)], // b
  [[[6, 0], [6, 10]], arcPts(3, 7, 3, 3, 0, 360, 14)], // d
  [[[0, 4], [0, 14]], arcPts(3, 7, 3, 3, 0, 360, 14)], // p
  [[[6, 4], [6, 14]], arcPts(3, 7, 3, 3, 0, 360, 14)], // q
  [[[0, 0], [0, 10]], [[0, 7], ...arcPts(3, 7, 3, 3, 180, 360, 8), [6, 10]]], // h
  [[[0, 4], [0, 10]], [[0, 7], ...arcPts(3, 7, 3, 3, 180, 360, 8), [6, 10]]], // n
  [[[0, 4], [0, 10]], [[0, 7], ...arcPts(3, 7, 3, 3, 180, 300, 6)]], // r
  [[[0, 7], [6, 7], ...arcPts(3, 7, 3, 3, 0, -320, 14)]], // e
  [[...arcPts(3, 7, 3, 3, -30, -330, 12)], [[6, 4], [6, 10]]], // a
  [[[0, 0], [3, 6]], [[6, 0], [1, 12]]], // y
  [[[0, 4], [0, 8], ...arcPts(3, 8, 3, 2, 180, 0, 8), [6, 4]], [[6, 4], [6, 10]]], // u
  [[...arcPts(3, 3, 3, 3, 180, 450, 12), [3, 7.5]], [[3, 9.8], [3, 10]]], // ?
  [[[3, 3.5], [3, 10]], [[3, 0], [3, 0.2]]], // i
  [[[3, 0], [3, 7]], [[3, 9.8], [3, 10]]], // !
  [[[4, 3.5], [4, 9], ...arcPts(2, 9, 2, 2, 0, 150, 6)], [[4, 0], [4, 0.2]]], // j
].map((strokes) => strokes.map((s) => s.map(([x, y]) => [x * 10, y * 10] as P)));

let latinCache: Sampled[] | null = null;
function latinTemplates(): Sampled[] {
  latinCache ??= LATIN.map((strokes) => sampled(normalise(strokes.flatMap((s) => sampleStroke(poly(s), 1.25))), LATIN_PROFILE));
  return latinCache;
}

const LATIN_MIN = 0.26;
/** Does the glyph (with its script's slant undone: italics are still letters) look Latin? */
function looksLatin(pts: P[], slant: number): boolean {
  const t = Math.tan(slant * DEG);
  const s = sampled(normalise(t ? pts.map(([x, y]) => [x - (50 - y) * t, y] as P) : pts), LATIN_PROFILE);
  // Most templates are ruled out by the glyph's own ink alone, before its mask is ever built.
  return latinTemplates().some((t) => unmatched(s.cells, maskOf(t), t.prof.penalty) < LATIN_MIN * s.cells.length && unmatched(t.cells, maskOf(s), s.prof.penalty) < LATIN_MIN * t.cells.length);
}

// Scratch grids for `inspect` (a stamp avoids clearing the self-retrace grid per stroke).
const seenAt = new Uint32Array(GRID * GRID);
const occ = new Uint8Array(GRID * GRID); // per-stroke ink bits
const firstIdx = new Int32Array(GRID * GRID);
let stamp = 0;

/**
 * Sample a glyph and check it is well formed. Returns its points, or a short reason naming why
 * the shape is degenerate ('cramped', 'retrace', 'disconnected', ...).
 */
function inspect(g: Glyph, root: boolean, loose: boolean): P[] | string {
  const per = g.map((s) => sampleStroke(s));
  const pts = per.flat();
  // Cheap geometric checks first.
  const b = bbox(pts);
  // Stay inside the box, clear of the edge (round caps need a margin).
  if (b.x0 < 5 || b.x1 > 95 || b.y0 < 5 || b.y1 > 95) return 'outside';
  // Control points too must stay in the box, so every path coordinate is within 0..100.
  const cb = glyphBox(g);
  if (cb.x0 < 0.5 || cb.x1 > 99.5 || cb.y0 < 0.5 || cb.y1 > 99.5) return 'outside';
  if (!root) {
    if (b.w > 40 || b.h > 40) return 'affix-size';
  } else {
    if (b.h < 52 || b.w < 26) return 'cramped';
    // Balanced: the ink's centre of mass sits near the middle of the box.
    let cx = 0, cy = 0;
    for (const p of pts) (cx += p[0]), (cy += p[1]);
    cx /= pts.length;
    cy /= pts.length;
    if (Math.abs(cx - 50) > 13 || Math.abs(cy - 50) > 18) return 'off-centre';
    // Consistent weight: total ink within a band.
    let length = 0;
    for (const s of per) for (let k = 1; k < s.length; k++) length += dist(s[k - 1], s[k]);
    if (length < 120 || length > 320) return length < 120 ? 'light' : 'heavy';
  }
  // Then stroke relations, on a 2-unit occupancy grid of per-stroke bits.
  occ.fill(0);
  per.forEach((s, i) => {
    for (const p of s) occ[cellOf(p[1]) * GRID + cellOf(p[0])] |= 1 << i;
  });
  /** Do other strokes' ink lie within ~3 units of p? */
  const nearOther = (p: P, i: number) => {
    const ci = cellOf(p[0]), cj = cellOf(p[1]);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const a = ci + di, b = cj + dj;
        if (a >= 0 && b >= 0 && a < GRID && b < GRID && occ[b * GRID + a] & ~(1 << i)) return true;
      }
    return false;
  };
  // No stroke may simply continue another in a straight line (it would read as one stroke).
  const ends = per.map((s) => {
    const n = s.length;
    return n < 3 ? [] : [{p: s[0], d: [s[0][0] - s[1][0], s[0][1] - s[1][1]]}, {p: s[n - 1], d: [s[n - 1][0] - s[n - 2][0], s[n - 1][1] - s[n - 2][1]]}];
  });
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++)
      for (const e of ends[i])
        for (const f of ends[j]) {
          if (dist(e.p, f.p) > 2.5) continue;
          // Outward directions pointing exactly apart: the two strokes form one straight line.
          const le = Math.hypot(e.d[0], e.d[1]), lf = Math.hypot(f.d[0], f.d[1]);
          if ((e.d[0] * f.d[0] + e.d[1] * f.d[1]) / (le * lf) < -0.97) return 'continuation';
        }
  for (let i = 0; i < per.length; i++) {
    const s = per[i];
    // Strokes must not retrace one another (crossings and joins are fine).
    let close = 0;
    for (const p of s) if (nearOther(p, i)) close++;
    const isDot = s.length <= 3;
    if (!isDot && close / s.length > 0.34) return 'retrace';
    if (isDot && close > 0) return 'blot'; // a dot touching a stroke reads as a blot
    // Connected families: every stroke but a dot touches another stroke.
    if (!loose && per.length > 1 && !isDot && close === 0) return 'disconnected';
    // Nor retrace itself (a stroke doubling back along its own path): count points that land
    // next to ink the same stroke laid down more than a few samples earlier.
    let self = 0;
    stamp++;
    for (let k = 0; k < s.length; k++) {
      const ci = cellOf(s[k][0]), cj = cellOf(s[k][1]);
      let hit = false;
      for (let dj = -1; dj <= 1 && !hit; dj++)
        for (let di = -1; di <= 1; di++) {
          const a = ci + di, b = cj + dj;
          if (a < 0 || b < 0 || a >= GRID || b >= GRID) continue;
          const c = b * GRID + a;
          if (seenAt[c] === stamp && k - firstIdx[c] > 4) {
            hit = true;
            break;
          }
        }
      if (hit) self++;
      const c = cj * GRID + ci;
      if (seenAt[c] !== stamp) {
        seenAt[c] = stamp;
        firstIdx[c] = k;
      }
    }
    if (self / s.length > 0.2) return 'self-retrace';
  }
  return pts;
}

const MIN_DISSIM = 45; // ask for 45 units of ink that the other glyph lacks: a whole stroke
const MIN_MIRROR = 30; // and no glyph is merely another one flipped
const MIN_AFFIX = 45; // affixes are compared enlarged (see `enlarge`)
const MIN_DISSIM_FLOOR = 32; // what a long search settles for (still clearly distinct at 36 px)
const RELAX = 1.6; // units per attempt

/** One direction of `dissim`, skipping the second when the first already settles `min`. */
function atLeast(a: Sampled, b: Sampled, min: number, mirrored: boolean) {
  const u = a.w * unmatched(mirrored ? a.mirror : a.cells, maskOf(b), b.prof.penalty);
  return u >= min ? u : Math.max(u, b.w * unmatched(mirrored ? b.mirror : b.cells, maskOf(a), a.prof.penalty));
}

/**
 * Worst-case dissimilarity of a candidate against the glyphs already chosen, counting a mirror
 * image as close. Stops as soon as the answer cannot beat `floor` (the best candidate so far).
 */
function closest(cand: Sampled, have: Sampled[], min: number, floor: number) {
  let worst = Infinity;
  for (const h of have) {
    let d = atLeast(cand, h, min, false);
    if (d >= min) d = Math.min(d, atLeast(cand, h, MIN_MIRROR, true) + (min - MIN_MIRROR));
    if (d < worst) worst = d;
    if (worst <= floor) break;
  }
  return worst;
}

const ATTEMPTS = 12; // per root glyph, before settling for the most distinct candidate seen
const AFFIX_ATTEMPTS = 120; // affixes are few, small and must not repeat: search harder
const NEAR = 4; // fallback candidates kept per glyph
const HARD_MIN = 26; // below this a fallback is too easily confused: search on

/** Affixes are at most about 30 units across; compare them at root scale. */
const AFFIX_SCALE = 2.8;
/** Enlarge about the affix's own centre (hanging affixes sit up on the headline). */
const sampledAffix = (pts: P[]) => {
  const b = bbox(pts), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return sampled(
    pts.map(([x, y]) => [50 + (x - cx) * AFFIX_SCALE, 50 + (y - cy) * AFFIX_SCALE]),
    GLYPH_PROFILE,
    5 * AFFIX_SCALE,
  );
};

/** A simple, always-valid glyph: a stave with a cut whose position depends on `i`. */
function emergency(i: number, root: boolean): {g: Glyph; s: Sampled} {
  const k = (i * 7) % 5;
  const g = root
    ? [poly([[50, 12], [50, 88]]), poly([[30, 20 + k * 12], [70, 30 + k * 12]])]
    : [poly([[40, 40 + k * 4], [60, 60 - k * 4]])];
  const pts = g.flatMap((st) => sampleStroke(st));
  return {g, s: root ? sampled(pts) : sampledAffix(pts)};
}

/**
 * Generate a script for one language. Deterministic in `seed`.
 * Roots have 2-4 strokes and fill the box; affixes have 1-2 strokes and are drawn small.
 */
export function generateScript(seed: number, counts: {roots: number; affixes: number}): {style: ScriptStyle; roots: GlyphShape[]; affixes: GlyphShape[]} {
  const rng = new Rng(seed ^ 0x5c1e7);
  const sr = rng.fork(1);
  const family = sr.pick(FAMILY_NAMES);
  const fam = FAMILIES[family];
  const style: ScriptStyle = {family, ...fam.style(sr)};
  const gr = rng.fork(2);
  // Roots are compared with roots; affixes, which all sit small in the middle of the box, with
  // each other only, after scaling up about the centre so that their shapes are what is compared.
  let have: Sampled[] = [];

  const make = (n: number, root: boolean): GlyphShape[] => {
    const out: GlyphShape[] = [];
    const min = root ? MIN_DISSIM : MIN_AFFIX;
    const floorMin = root ? MIN_DISSIM_FLOOR : MIN_AFFIX;
    const [lo, hi] = root ? [2, 4] : [1, 2];
    for (let i = 0; i < n; i++) {
      type Cand = {g: Glyph; s: Sampled; pts: P[]; score: number; latin?: boolean};
      let chosen: {g: Glyph; s: Sampled} | null = null;
      let spare: Cand | null = null;
      const near: Cand[] = []; // the most distinct candidates that fell short, best first
      // Keep drawing until a candidate is distinct enough (and not Latin-looking); after `tries`,
      // settle for the most distinct non-Latin candidate that fell short (or, failing that, any
      // well-formed one). The Latin check is deferred to candidates that would be chosen.
      const tries = root ? ATTEMPTS : AFFIX_ATTEMPTS;
      const short = () => !near.length || near[0].score < HARD_MIN;
      for (let attempt = 0; attempt < tries || (short() && attempt < 4 * tries); attempt++) {
        const g = settleDots(root ? fam.root(gr, style) : fam.affix(gr, style));
        if (g.length < lo || g.length > hi) continue;
        const pts = inspect(g, root, fam.loose);
        if (typeof pts === 'string') continue;
        const s = root ? sampled(pts) : sampledAffix(pts);
        const thr = Math.max(floorMin, min - RELAX * attempt);
        // `closest` may stop early once a candidate can neither be accepted nor enter `near`.
        const floor = near.length === NEAR ? near[NEAR - 1].score : -1;
        const score = closest(s, have, min, Math.min(floor, thr - 1e-9));
        const c: Cand = {g, s, pts, score};
        spare ??= c;
        // Ask for `min`, relaxing gently towards `floorMin` the longer the search runs: late in a
        // large set, a glyph a little under `min` beats a long search for marginal gains.
        if (score >= thr) {
          c.latin = looksLatin(pts, style.slant);
          if (!c.latin) {
            chosen = c;
            break;
          }
        }
        if (score > floor) {
          near.push(c);
          near.sort((a, b) => b.score - a.score);
          if (near.length > NEAR) near.pop();
        }
      }
      // Distinctness outranks Latin-avoidance: two identical glyphs would make a puzzle unfair.
      // (A distinct glyph that looks a little like a letter is kept in reserve for this case.)
      chosen ??= near.find((c) => c.score >= HARD_MIN && !(c.latin ?? looksLatin(c.pts, style.slant))) ?? near[0] ?? spare;
      // Last resort, never expected in practice (no seed in a 5,000-seed sweep needs it): a plain
      // figure that is valid by construction, so generation can never fail.
      chosen ??= emergency(i, root);
      have.push(chosen.s);
      out.push({strokes: chosen.g.map(toPath)});
    }
    return out;
  };

  const roots = make(counts.roots, true);
  have = [];
  const affixes = make(counts.affixes, false);
  return {style, roots, affixes};
}

/** The dissimilarity of two glyphs as the generator measures it: units of ink one lacks. */
export function glyphDissimilarity(a: GlyphShape, b: GlyphShape, opts: {mirrored?: boolean; affix?: boolean} = {}): number {
  const prep = (g: GlyphShape) => (opts.affix ? sampledAffix(glyphPoints(g)) : sampled(glyphPoints(g)));
  return dissim(prep(a), prep(b), opts.mirrored);
}

/** Sample a GlyphShape's paths back into points (parses the M/L/Q/C paths this module emits). */
export function glyphPoints(g: GlyphShape): [number, number][] {
  return g.strokes.flatMap((d) => sampleStroke(parsePath(d)));
}

function parsePath(d: string): Stroke {
  const tok = d.trim().split(/\s+/);
  let i = 0;
  const p = (): P => [Number(tok[i++]), Number(tok[i++])];
  if (tok[i++] !== 'M') throw new Error(`bad path: ${d}`);
  const s: Stroke = {m: p(), segs: []};
  while (i < tok.length) {
    const c = tok[i++];
    if (c === 'L') s.segs.push({k: 'L', p: p()});
    else if (c === 'Q') s.segs.push({k: 'Q', c: p(), p: p()});
    else if (c === 'C') s.segs.push({k: 'C', a: p(), b: p(), p: p()});
    else throw new Error(`bad path command ${c} in ${d}`);
  }
  return s;
}

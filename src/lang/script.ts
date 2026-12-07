/**
 * Procedural writing systems.
 *
 * Every language gets a script of its own: a family of glyphs that share one hand, one set of
 * stroke habits and one way of using the box, while staying clearly distinguishable from each
 * other. A script is chosen from several families that build glyphs in genuinely different ways:
 *
 *  - incised : straight cuts on a narrow node grid around a vertical stave (carved-wood logic)
 *  - seal    : right-angled strokes on a square grid, interlocking like a stamp, corners rounded
 *  - hanging : forms hanging from a headline that is drawn last, like a line of washing
 *  - looped  : one flowing slanted pen line with loops, plus a short secondary mark
 *  - brush   : a few separate curved strokes with hooks and dots, composed in a square
 *  - orbital : compass-drawn rings and arcs joined by straight stems, a constructed look
 *
 * Within a family, each language also picks its own proportions, slant, grid, corner rounding and
 * stroke preferences, so two "incised" days still look like two different scripts.
 *
 * Output glyphs are monoline SVG path strings in a 0..100 box, one string per pen movement in a
 * natural writing order (top to bottom, left to right; a headline last). Only M, L, Q and C
 * commands are emitted. Roots fill the box (height 76 units, width per style); affixes are small
 * 1-2 stroke marks drawn in the same 0..100 box (about 30 units across) so the UI can render every
 * glyph in an identical box and the affix reads as a diacritic-sized mark between roots.
 *
 * Quality control: each candidate glyph is sampled to points and rejected if it is degenerate
 * (cramped, off-centre, strokes retracing each other, too much or too little ink), if it looks
 * like a Latin letter or digit, or if it is too close to (or to the mirror image of) a glyph the
 * script already has. Dissimilarity is the fraction of one glyph's ink with no ink of the other
 * glyph within a small tolerance, taken in the worse direction.
 */
import type {GlyphShape} from '../core/types';
import {Rng} from '../core/rng';

export type ScriptFamily = 'incised' | 'seal' | 'hanging' | 'looped' | 'brush' | 'orbital';

export type ScriptStyle = {
  family: ScriptFamily;
  /** Width of the root glyph box in 0..100 units; roots are 76 units tall, centred at (50, 50). */
  width: number;
  /** Forward slant in degrees (positive leans right). */
  slant: number;
  /** How curved the strokes are: 0 = straight segments only, 1 = fully curved. Descriptive. */
  curvature: number;
  /** Corner rounding radius for straight-stroke families, in box units (0 = sharp). */
  corner: number;
  /** Headline height (y) for hanging-bar scripts, null when the script has no headline. */
  bar: number | null;
  /** Grid resolution (nodes per axis) for grid-built families; 0 when not grid-built. */
  grid: number;
  /** Probability that a glyph is built mirror-symmetric where the family allows it. */
  symmetry: number;
  /** Family-specific stroke preference in 0..1 (twig direction, loopiness, ring size, ...). */
  lean: number;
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
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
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
 * logic (constant curvature, tangent continuity). Heading 0 = +x; positive turns are clockwise
 * on screen (y points down).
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
  /** Turn along a circular arc of radius r through `deg` degrees (sign = direction). */
  arc(r: number, deg: number) {
    const n = Math.max(1, Math.ceil(Math.abs(deg) / 90));
    const a = (deg * DEG) / n;
    const side = Math.sign(a);
    for (let i = 0; i < n; i++) {
      const cx = this.x + Math.cos(this.h + (side * Math.PI) / 2) * r;
      const cy = this.y + Math.sin(this.h + (side * Math.PI) / 2) * r;
      const k = (4 / 3) * Math.tan(Math.abs(a) / 4) * r;
      const p0: P = [this.x, this.y];
      const h1 = this.h + a;
      // Rotate the start point about the centre by `a`.
      const dx = p0[0] - cx, dy = p0[1] - cy;
      const p3: P = [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
      const p1: P = [p0[0] + Math.cos(this.h) * k, p0[1] + Math.sin(this.h) * k];
      const p2: P = [p3[0] - Math.cos(h1) * k, p3[1] - Math.sin(h1) * k];
      this.stroke.segs.push({k: 'C', a: p1, b: p2, p: p3});
      [this.x, this.y, this.h] = [p3[0], p3[1], h1];
    }
    return this;
  }
  /** Turn on the spot (only sensible between straight runs: a sharp corner). */
  turn(deg: number) {
    this.h += deg * DEG;
    return this;
  }
}

/** A full circle as one stroke, starting at angle a0 (degrees) and running in direction dir. */
function ring(cx: number, cy: number, r: number, a0: number, dir: 1 | -1, sweep = 360): Stroke {
  const x = cx + Math.cos(a0 * DEG) * r, y = cy + Math.sin(a0 * DEG) * r;
  return new Pen(x, y, a0 * DEG + (dir * Math.PI) / 2).arc(r, dir * sweep).stroke;
}

function mapStroke(s: Stroke, f: (p: P) => P): Stroke {
  return {
    m: f(s.m),
    segs: s.segs.map((g): Seg => (g.k === 'L' ? {k: 'L', p: f(g.p)} : g.k === 'Q' ? {k: 'Q', c: f(g.c), p: f(g.p)} : {k: 'C', a: f(g.a), b: f(g.b), p: f(g.p)})),
  };
}
const mapGlyph = (g: Glyph, f: (p: P) => P) => g.map((s) => mapStroke(s, f));

/** Points every ~`step` units along a stroke (curves flattened adaptively). */
function sampleStroke(s: Stroke, step = 2.5): P[] {
  const out: P[] = [s.m];
  let cur = s.m;
  for (const g of s.segs) {
    let f: (t: number) => P;
    let approx: number;
    if (g.k === 'L') {
      const a = cur;
      f = (t) => lerp(a, g.p, t);
      approx = dist(a, g.p);
    } else if (g.k === 'Q') {
      const a = cur;
      f = (t) => lerp(lerp(a, g.c, t), lerp(g.c, g.p, t), t);
      approx = dist(a, g.c) + dist(g.c, g.p);
    } else {
      const a = cur;
      f = (t) => {
        const ab = lerp(a, g.a, t), bc = lerp(g.a, g.b, t), cd = lerp(g.b, g.p, t);
        return lerp(lerp(ab, bc, t), lerp(bc, cd, t), t);
      };
      approx = dist(a, g.a) + dist(g.a, g.b) + dist(g.b, g.p);
    }
    const n = Math.max(1, Math.ceil(approx / step));
    for (let i = 1; i <= n; i++) out.push(f(i / n));
    cur = g.p;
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

/** Uniformly scale and centre a glyph into a w x h box centred at (cx, cy), then shear for slant. */
function fit(g: Glyph, w: number, h: number, cx: number, cy: number, slant: number): Glyph {
  const b = bbox(g.flatMap((s) => sampleStroke(s, 4)));
  const k = Math.min(w / Math.max(b.w, 1e-6), h / Math.max(b.h, 1e-6));
  const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
  const t = Math.tan(slant * DEG);
  return mapGlyph(g, ([x, y]) => {
    const X = cx + (x - mx) * k, Y = cy + (y - my) * k;
    return [X + (cy - Y) * t, Y];
  });
}

// ---------------------------------------------------------------------------------------------
// Families. Each builds one root glyph in 0..100 box coordinates (or in free coordinates that
// `fit` then places), plus a small affix generator.

type Family = {
  root(r: Rng, s: ScriptStyle): Glyph;
  affix(r: Rng, s: ScriptStyle): Glyph;
  /** Whether disconnected pieces are part of the family's look (dots, separate strokes). */
  loose: boolean;
};

/** Mirror a stroke about the vertical axis x = 50. */
const mirror = (s: Stroke) => mapStroke(s, ([x, y]) => [100 - x, y]);

const incised: Family = {
  loose: false,
  root(r, s) {
    const rows = s.grid;
    const xs = [50 - s.width / 2, 50, 50 + s.width / 2];
    const ys = Array.from({length: rows}, (_, i) => 12 + (76 * i) / (rows - 1));
    const N = (c: number, k: number): P => [xs[c], ys[k]];
    const last = rows - 1;
    const g: Glyph = [];
    const add = (...pts: P[]) => g.push(poly(pts));
    // Twigs mostly slant one way in a given script: `lean` is the chance a twig rises.
    const dr = () => (r.chance(s.lean) ? -1 : 1);
    const kind = r.next();
    if (kind < 0.62) {
      // A stave with branches cut off it.
      const c = r.pick([0, 0, 1, 1, 1, 2]);
      const top = r.chance(0.85) ? 0 : 1;
      add(N(c, top), N(c, last));
      const sym = c === 1 && r.chance(s.symmetry);
      const nb = sym ? 1 : r.int(1, 3);
      for (let i = 0; i < nb; i++) {
        const side = c === 0 ? 1 : c === 2 ? -1 : r.pick([-1, 1]);
        const reach = c === 1 ? 1 : r.pick([1, 2]);
        const k = r.int(top, last);
        const t = r.next();
        let pts: P[] | null = null;
        if (t < 0.5) {
          const d = r.chance(0.12) ? 0 : dr();
          if (k + d >= top && k + d <= last) pts = [N(c, k), N(c + side * reach, k + d)];
        } else if (t < 0.75) {
          const d = dr();
          if (k + 2 * d >= top && k + 2 * d <= last) pts = [N(c, k), N(c + side * reach, k + d), N(c, k + 2 * d)];
        } else if (t < 0.88 && c === 1) {
          const d = dr();
          if (k + d >= top && k + d <= last) pts = [N(0, k), N(2, k + d)];
        } else {
          if (k + 2 <= last) pts = [N(c, k), N(c + side * reach, k + 1), N(c + side * reach, k + 2)];
        }
        if (!pts) continue;
        add(...pts);
        if (sym) g.push(mirror(g[g.length - 1]));
      }
    } else if (kind < 0.84) {
      // Twin staves joined by cuts.
      const top = r.chance(0.7) ? 0 : 1;
      add(N(0, top), N(0, last));
      add(N(2, top), N(2, last));
      const k = r.int(top, last - 1);
      const t = r.next();
      if (t < 0.45) add(N(0, k), N(2, k + r.pick([1, 2].filter((d) => k + d <= last))));
      else if (t < 0.8 && k + 1 <= last) {
        const d = k === top ? 1 : k + 1 > last ? -1 : dr();
        add(N(0, k), N(1, k + d), N(2, k));
      } else add(N(0, k), N(2, k), N(0, Math.min(last, k + 2)));
    } else {
      // Staveless forms: a zigzag or lozenge, with one cut through it.
      const k = r.int(0, Math.max(0, last - 3));
      if (r.chance(0.5)) {
        const pts: P[] = [];
        const start = r.pick([0, 2]);
        for (let i = 0; i <= Math.min(3, last - k); i++) pts.push(N(i % 2 === 0 ? start : 2 - start, k + i));
        add(...pts);
        add(N(1, 0), N(1, last));
      } else {
        const m = r.int(1, last - 1);
        add(N(1, m - 1), N(2, m), N(1, m + 1), N(0, m), N(1, m - 1));
        if (r.chance(0.5)) add(N(1, 0), N(1, last));
        else add(N(0, r.chance(0.5) ? 0 : last), N(2, r.chance(0.5) ? 0 : last));
      }
    }
    return g;
  },
  affix(r, s) {
    // Small cut marks sitting at mid-height: a single slash, a chevron, a cross or two ticks.
    const w = Math.max(16, s.width * 0.4), h = 30;
    const x0 = 50 - w / 2, x1 = 50 + w / 2, y0 = 50 - h / 2, y1 = 50 + h / 2;
    const t = r.int(0, 4);
    if (t === 0) return [poly([[x0, y1], [x1, y0]])];
    if (t === 1) return [poly([[x0, y0], [50, y1], [x1, y0]])];
    if (t === 2) return [poly([[x0, y0], [x1, y1]]), poly([[x1, y0], [x0, y1]])];
    if (t === 3) return [poly([[x0, y0], [x0, y1]]), poly([[x0, y1 - 8], [x1, y0 + 4]])];
    return [poly([[50, y0], [50, y1]]), poly([[x0, 50 + 6 * (r.chance(0.5) ? 1 : -1)], [x1, 50 - 6]])];
  },
};

const seal: Family = {
  loose: false,
  root(r, s) {
    const n = s.grid;
    const x0 = 50 - s.width / 2, cw = s.width / (n - 1), ch = 72 / (n - 1);
    const N = ([i, j]: [number, number]): P => [x0 + i * cw, 14 + j * ch];
    const used = new Set<string>();
    const nodes: [number, number][] = [];
    const edgeKey = (a: [number, number], b: [number, number]) => (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a}|${b}` : `${b}|${a}`);
    /** Commit an orthogonal node path if none of its unit edges are already drawn. */
    const commit = (path: [number, number][]) => {
      const es: string[] = [];
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]];
        const steps = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
        for (let k = 0; k < steps; k++) es.push(edgeKey([a[0] + dx * k, a[1] + dy * k], [a[0] + dx * (k + 1), a[1] + dy * (k + 1)]));
      }
      if (es.some((e) => used.has(e)) || new Set(es).size !== es.length) return false;
      es.forEach((e) => used.add(e));
      nodes.push(...path);
      paths.push(path);
      return true;
    };
    const paths: [number, number][][] = [];
    const m = n - 1;
    const sym = r.chance(s.symmetry);
    if (r.chance(0.65)) {
      const frames: [number, number][][] = [
        [[0, m], [0, 0], [m, 0], [m, m]],
        [[m, 0], [0, 0], [0, m], [m, m]],
        [[0, 0], [m, 0], [m, m], [0, m]],
        [[0, 0], [0, m], [m, m]],
        [[0, 0], [m, 0], [m, m]],
        [[0, 0], [m, 0], [m, r.int(1, m - 1)]],
        [[0, m], [0, 0], [m, 0]],
      ];
      commit(r.pick(sym ? [frames[0], [[0, 0], [m, 0]] as [number, number][], [[0, m], [m, m]] as [number, number][]] : frames));
    }
    const want = r.int(2, sym ? 3 : 4);
    for (let tries = 0; paths.length < want && tries < 40; tries++) {
      const start: [number, number] = nodes.length && r.chance(0.7) ? r.pick(nodes) : [r.int(0, m), r.int(0, m)];
      let cur = start;
      let dir = r.int(0, 3);
      const path: [number, number][] = [cur];
      const segs = r.int(1, 3);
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
        const mp = path.map(([i, j]) => [m - i, j] as [number, number]);
        const same = mp.every((q, i) => q[0] === path[i][0] && q[1] === path[i][1]);
        if (same) {
          if (!commit(path)) continue;
        } else {
          const snapshot = new Set(used);
          if (!commit(path)) continue;
          if (!commit(mp)) {
            used.clear();
            snapshot.forEach((e) => used.add(e));
            paths.pop();
          }
        }
      } else commit(path);
    }
    // Natural order: strokes that start higher (then further left) are written first.
    const strokes = paths.map((p) => ({start: p[0], s: poly(p.map(N), s.corner)}));
    strokes.sort((a, b) => a.start[1] - b.start[1] || a.start[0] - b.start[0]);
    return strokes.map((x) => x.s);
  },
  affix(r, s) {
    const w = 26, h = 26, x0 = 50 - w / 2, y0 = 50 - h / 2, x1 = x0 + w, y1 = y0 + h;
    const c = s.corner * 0.6;
    const t = r.int(0, 4);
    if (t === 0) return [poly([[x0, y0], [x1, y0], [x1, y1]], c)];
    if (t === 1) return [poly([[x0, y0], [x0, y1], [x1, y1]], c), poly([[50, y0], [50, 50]])];
    if (t === 2) return [poly([[x0, y0], [x1, y0]]), poly([[x0, y1], [x1, y1]])];
    if (t === 3) return [poly([[x1, y0], [x0, y0], [x0, y1], [x1, y1]], c)];
    return [poly([[x0, 50], [x1, 50]]), poly([[50, y0], [50, y1]])];
  },
};

const hanging: Family = {
  loose: false,
  root(r, s) {
    const by = s.bar ?? 22;
    const L = 50 - s.width / 2, R = 50 + s.width / 2, bottom = 86;
    const g: Glyph = [];
    const kind = r.next();
    const curl = s.lean; // how readily forms end in a curl
    // The headline is written last, so build the body first.
    const stemX = r.pick([R - 6, R - 6, 50]);
    const stemEnd = r.chance(0.8) ? bottom : r.range(62, 72);
    const hasStem = kind < 0.75;
    if (hasStem) {
      const p = new Pen(stemX, by, Math.PI / 2).fwd(stemEnd - by - (r.chance(curl * 0.5) ? 8 : 0));
      if (p.y < stemEnd - 1) p.arc(8, stemX > 50 ? 90 : -90);
      g.push(p.stroke);
    }
    const nBody = r.int(1, hasStem ? 2 : 2);
    for (let i = 0; i < nBody; i++) {
      const t = r.next();
      const leftEdge = L + 4;
      const span = (hasStem ? stemX : R) - leftEdge;
      if (t < 0.3) {
        // Bowl: down from the headline, round the bottom, back up into the stem.
        const xa = leftEdge + r.range(0, span * 0.25);
        const depth = r.range(30, 52);
        const xb = hasStem ? stemX : R - 4;
        const yb = hasStem ? by + depth * r.range(0.3, 0.7) : by;
        g.push({m: [xa, by], segs: [{k: 'C', a: [xa - 4, by + depth * 0.9], b: [xb - 6, by + depth * 1.1], p: [xb, yb]}]});
      } else if (t < 0.55) {
        // Loop: leaves the stem leftwards and ties a small loop, then trails down.
        const y = by + r.range(18, 40);
        const p = new Pen(hasStem ? stemX : R - 8, y, Math.PI).fwd(r.range(span * 0.25, span * 0.45));
        const rr = r.range(8, 12);
        p.arc(rr, -r.range(250, 300));
        p.fwd(r.range(8, 16));
        g.push(p.stroke);
      } else if (t < 0.8) {
        // Hook: falls from the headline, swings left, curls up.
        const xa = leftEdge + span * r.range(0.35, 0.7);
        const p = new Pen(xa, by, Math.PI / 2).fwd(r.range(14, 26));
        p.arc(r.range(10, 16), 90 * (r.chance(0.5) ? 1 : 1)).arc(r.range(7, 10), r.range(120, 180));
        g.push(p.stroke);
      } else {
        // Hanging curve: an S-shaped stroke from the headline.
        const xa = leftEdge + span * r.range(0.1, 0.4);
        const p = new Pen(xa, by, Math.PI / 2).arc(r.range(14, 22), -60).arc(r.range(14, 22), 120 + r.range(0, 50));
        g.push(p.stroke);
      }
    }
    // Occasionally a mark above the headline.
    if (g.length < 3 && r.chance(0.3)) {
      const x = r.range(L + 10, R - 10);
      g.push(new Pen(x, by, -Math.PI / 2 - 0.35).fwd(6).arc(6, 100).stroke);
    }
    g.push(poly([[L, by], [R, by]]));
    return g;
  },
  affix(r, s) {
    // A short length of headline with a small mark hanging from it, so affixes join the line.
    const by = s.bar ?? 22;
    const x0 = 36, x1 = 64;
    const t = r.int(0, 3);
    const bar = poly([[x0, by], [x1, by]]);
    if (t === 0) return [new Pen(50, by, Math.PI / 2).fwd(12).arc(6, 160).stroke, bar];
    if (t === 1) return [poly([[50, by], [50, by + 26]]), bar];
    if (t === 2) return [new Pen(44, by, Math.PI / 2).arc(9, -170).stroke, bar];
    return [new Pen(50, by, -Math.PI / 2 - 0.3).fwd(5).arc(6, 110).stroke, bar];
  },
};

const looped: Family = {
  loose: true,
  root(r, s) {
    const p = new Pen(0, 0, r.pick([Math.PI / 2, -Math.PI / 4, 0, Math.PI * 0.75]));
    const ops = r.int(3, 5);
    let loops = 0;
    for (let i = 0; i < ops; i++) {
      const t = r.next();
      const dir = r.chance(0.5) ? 1 : -1;
      if (t < s.lean * 0.5 && loops < 1) {
        p.arc(r.range(5, 8), dir * r.range(290, 330));
        loops++;
      } else if (t < 0.6) p.arc(r.range(8, 16), dir * r.range(70, 180));
      else p.fwd(r.range(10, 26));
    }
    const main = p.stroke;
    const g: Glyph = [main];
    const pts = sampleStroke(main);
    const b = bbox(pts);
    const extra = r.int(1, 2);
    for (let i = 0; i < extra; i++) {
      const t = r.next();
      if (t < 0.4) {
        // A dot above or below.
        const x = r.range(b.x0, b.x1), y = r.chance(0.6) ? b.y0 - 10 : b.y1 + 10;
        g.push(poly([[x - 1.5, y + 1], [x + 1.5, y - 1]]));
      } else if (t < 0.75) {
        // A crossbar through the body.
        const y = r.range(b.y0 + b.h * 0.25, b.y1 - b.h * 0.25);
        g.push(poly([[b.x0 - 3, y], [b.x1 + 3, y + r.range(-4, 4)]]));
      } else {
        // A small tail stroke off the end of the main line.
        const q = new Pen(p.x + 6, p.y, p.h).arc(6, r.chance(0.5) ? 140 : -140);
        g.push(q.stroke);
      }
    }
    return fit(g, s.width, 70, 50, 50, s.slant);
  },
  affix(r, s) {
    const t = r.int(0, 3);
    let g: Glyph;
    if (t === 0) g = [new Pen(0, 0, 0).arc(6, -320).stroke];
    else if (t === 1) g = [poly([[0, 0], [1, -1]]), poly([[8, 0], [9, -1]])];
    else if (t === 2) g = [new Pen(0, 0, Math.PI / 2).fwd(10).arc(6, -150).stroke];
    else g = [new Pen(0, 0, 0).arc(10, 70).arc(10, -70).stroke];
    return fit(g, 28, 28, 50, 52, s.slant);
  },
};

const brush: Family = {
  loose: true,
  root(r, s) {
    // A brush stroke vocabulary in a unit cell; strokes are then placed in layout cells.
    const stroke = (kind: number): Stroke => {
      switch (kind) {
        case 0: // gently arched horizontal, maybe with a hook
          return (() => {
            const p = new Pen(0, 0, -0.12).arc(60, 16).fwd(2);
            if (r.chance(s.lean)) p.arc(4, 130);
            return p.stroke;
          })();
        case 1: // vertical, maybe hooked at the foot
          return (() => {
            const p = new Pen(0, 0, Math.PI / 2).fwd(r.range(30, 42));
            if (r.chance(s.lean)) p.arc(5, r.chance(0.5) ? 140 : -140);
            return p.stroke;
          })();
        case 2: // falling sweep to the lower left
          return new Pen(0, 0, Math.PI / 2).arc(r.range(30, 46), 50).stroke;
        case 3: // bowl
          return new Pen(0, 0, Math.PI / 2 + 0.3).arc(r.range(12, 18), -r.range(130, 190)).stroke;
        case 4: // dot / short tick
          return new Pen(0, 0, Math.PI * 0.3).arc(6, -35).stroke;
        default: // S-curve
          return new Pen(0, 0, 0.6).arc(14, 70).arc(14, -110).stroke;
      }
    };
    const layouts: [number, number, number, number][][] = [
      [[0, 0, 1, 1], [0, 0, 1, 1]],
      [[0, 0, 1, 0.45], [0, 0.55, 1, 1]],
      [[0, 0, 0.45, 1], [0.55, 0, 1, 1]],
      [[0, 0, 0.4, 1], [0.5, 0, 1, 0.45], [0.5, 0.55, 1, 1]],
      [[0, 0, 1, 0.4], [0, 0.5, 0.45, 1], [0.55, 0.5, 1, 1]],
      [[0, 0, 1, 1], [0.2, 0.2, 0.8, 0.8], [0, 0, 1, 1]],
    ];
    const lay = r.pick(layouts);
    const g: Glyph = [];
    for (const [ax, ay, bx, by] of lay) {
      const st = stroke(r.chance(0.12) ? 4 : r.int(0, 5));
      const b = bbox(sampleStroke(st, 3));
      const cw = (bx - ax) * 100, ch = (by - ay) * 100;
      const isDot = b.w < 12 && b.h < 12;
      const k = isDot ? 1 : Math.min(cw / Math.max(b.w, 1), ch / Math.max(b.h, 1)) * r.range(0.75, 1);
      const ox = ax * 100 + (cw - b.w * k) * r.next(), oy = ay * 100 + (ch - b.h * k) * r.next();
      g.push(mapStroke(st, ([x, y]) => [ox + (x - b.x0) * k, oy + (y - b.y0) * k]));
    }
    return fit(g, s.width, 72, 50, 50, s.slant);
  },
  affix(r, s) {
    const t = r.int(0, 3);
    let g: Glyph;
    if (t === 0) g = [new Pen(0, 0, Math.PI * 0.3).arc(8, -40).stroke, new Pen(10, 2, Math.PI * 0.3).arc(8, -40).stroke];
    else if (t === 1) g = [new Pen(0, 0, Math.PI / 2).fwd(10).arc(5, 140).stroke];
    else if (t === 2) g = [new Pen(0, 0, -0.1).arc(40, 14)!.stroke];
    else g = [new Pen(0, 0, Math.PI / 2 + 0.3).arc(9, -170).stroke];
    return fit(g, 28, 28, 50, 52, s.slant);
  },
};

const orbital: Family = {
  loose: false,
  root(r, s) {
    const R = 10 + s.lean * 6;
    const L = 50 - s.width / 2, Rt = 50 + s.width / 2;
    const top = 12, bot = 88;
    const g: Glyph = [];
    const kind = r.next();
    const ys = [top + R, 50, bot - R];
    if (kind < 0.45) {
      // A stem with a ring or half-ring hung on it.
      const sx = r.pick([L + 2 * R, 50, Rt - 2 * R]);
      const y0 = r.chance(0.8) ? top : 50 - R;
      g.push(poly([[sx, y0], [sx, bot]]));
      const cy = r.pick(ys);
      const side = sx < 45 ? 1 : sx > 55 ? -1 : r.pick([-1, 1]);
      const t = r.next();
      if (t < 0.5) g.push(ring(sx + side * R, cy, R, side > 0 ? 180 : 0, side > 0 ? 1 : -1));
      else if (t < 0.8) g.push(ring(sx, cy, R, side > 0 ? -90 : -90, side > 0 ? 1 : -1, 180));
      else g.push(ring(sx + side * R * 1.2, cy, R * 0.8, 0, 1));
      if (r.chance(0.6)) {
        const yy = r.pick(ys.filter((y) => y !== cy));
        if (r.chance(0.5)) g.push(poly([[sx - side * R * 1.4, yy], [sx + side * R * 1.4, yy]]));
        else g.push(ring(sx - side * R * 1.3, yy, 2, 0, 1));
      }
    } else if (kind < 0.75) {
      // A ring with spokes.
      const cy = r.pick([50, 50, ys[0] + 6, ys[2] - 6]);
      const rr = R * 1.4;
      g.push(ring(50, cy, rr, -90, 1));
      const ang = r.pick([[90], [-90], [90, -90], [0, 180], [45, 135], [-45, -135], [90, 0]]);
      for (const a of ang) {
        const ux = Math.cos(a * DEG), uy = Math.sin(a * DEG);
        const len = Math.min(a === 90 ? bot - cy : a === -90 ? cy - top : 999, 40) - rr;
        if (len < 8) continue;
        g.push(poly([[50 + ux * rr, cy + uy * rr], [50 + ux * (rr + len), cy + uy * (rr + len)]]));
      }
    } else {
      // Two arcs facing each other or stacked, with a crossing stem.
      const a1 = r.pick([0, 90, 180, 270]);
      const cy1 = r.pick([ys[0] + 4, 50 - R]);
      const cy2 = r.pick([50 + R, ys[2] - 4]);
      g.push(ring(50, cy1, R * 1.3, a1, 1, 180));
      g.push(ring(50, cy2, R * 1.3, (a1 + r.pick([90, 180, 270])) % 360, 1, 180));
      if (r.chance(0.7)) g.push(poly([[50, top], [50, bot]]));
    }
    return g;
  },
  affix(r, s) {
    const R = 6 + s.lean * 2;
    const t = r.int(0, 3);
    if (t === 0) return [ring(50, 50, R, -90, 1)];
    if (t === 1) return [ring(50, 44, R, -90, 1), poly([[50, 44 + R], [50, 64]])];
    if (t === 2) return [ring(50, 50, R + 2, 180, 1, 180)];
    return [ring(44, 50, 2, 0, 1), ring(58, 50, 2, 0, 1)];
  },
};

const FAMILIES: Record<ScriptFamily, Family> = {incised, seal, hanging, looped, brush, orbital};
const FAMILY_NAMES = Object.keys(FAMILIES) as ScriptFamily[];

function makeStyle(r: Rng): ScriptStyle {
  const family = r.pick(FAMILY_NAMES);
  const base: ScriptStyle = {family, width: 60, slant: 0, curvature: 0, corner: 0, bar: null, grid: 0, symmetry: 0.3, lean: r.next(), strokeWidth: 7};
  switch (family) {
    case 'incised':
      return {...base, width: r.range(44, 58), grid: r.pick([4, 5, 5]), symmetry: r.range(0.1, 0.5), lean: r.pick([0.2, 0.5, 0.8]), strokeWidth: 6.5};
    case 'seal':
      return {...base, width: r.range(62, 74), grid: r.pick([4, 5]), corner: r.pick([0, 4, 9]), symmetry: r.range(0.2, 0.6), strokeWidth: 7.5};
    case 'hanging':
      return {...base, width: r.range(62, 74), bar: r.range(18, 24), curvature: 0.7, strokeWidth: 7};
    case 'looped':
      return {...base, width: r.range(48, 62), slant: r.range(6, 16), curvature: 1, lean: r.range(0.4, 1), strokeWidth: 6};
    case 'brush':
      return {...base, width: r.range(64, 76), slant: r.range(-3, 3), curvature: 0.8, lean: r.range(0.2, 0.7), strokeWidth: 7.5};
    case 'orbital':
      return {...base, width: r.range(56, 70), curvature: 0.6, lean: r.next(), strokeWidth: 6.5};
  }
}

// ---------------------------------------------------------------------------------------------
// Quality control: point samples, a coarse distance field, dissimilarity and Latin look-alikes.

const GRID = 26; // distance-field cells per side over the 0..100 box
const CELL = 100 / GRID;
const TOL = 7; // ink within this many units counts as "the same ink"

type Sampled = {pts: P[]; field: Float32Array};

function distanceField(pts: P[]): Float32Array {
  const f = new Float32Array(GRID * GRID);
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const cx = (i + 0.5) * CELL, cy = (j + 0.5) * CELL;
      let best = Infinity;
      for (const [x, y] of pts) {
        const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d < best) best = d;
      }
      f[j * GRID + i] = Math.sqrt(best);
    }
  return f;
}

const lookup = (f: Float32Array, x: number, y: number) => {
  const i = Math.min(GRID - 1, Math.max(0, Math.floor(x / CELL)));
  const j = Math.min(GRID - 1, Math.max(0, Math.floor(y / CELL)));
  return f[j * GRID + i];
};

/** Fraction of A's ink with no B ink nearby (B optionally mirrored left-right). */
function unmatched(a: P[], b: Float32Array, mirrorB = false) {
  let n = 0;
  for (const [x, y] of a) if (lookup(b, mirrorB ? 100 - x : x, y) > TOL) n++;
  return n / a.length;
}

/** Dissimilarity in 0..1: share of ink in the less-covered glyph that the other glyph lacks. */
function dissim(a: Sampled, b: Sampled, mirrored = false) {
  return Math.max(unmatched(a.pts, b.field, mirrored), unmatched(b.pts, a.field, mirrored));
}

const sampled = (pts: P[]): Sampled => ({pts, field: distanceField(pts)});

/** Normalise points to an 80-unit box around (50, 50), preserving aspect, for shape-only checks. */
function normalise(pts: P[]): P[] {
  const b = bbox(pts);
  const k = 80 / Math.max(b.w, b.h, 1e-6);
  const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
  return pts.map(([x, y]) => [50 + (x - mx) * k, 50 + (y - my) * k]);
}

/**
 * Latin letters and digits as rough skeletons on a 6 x 10 grid (curves as point runs). A glyph
 * whose normalised shape nearly matches one of these is rejected: players should never read an
 * invented glyph as "an E".
 */
function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 10): P[] {
  return Array.from({length: n + 1}, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as P;
  });
}
const LATIN: P[][][] = [
  [[[0, 10], [3, 0], [6, 10]], [[1.2, 6], [4.8, 6]]], // A
  [[[0, 0], [0, 10]], [[0, 0], [3.5, 0], ...arcPts(3.5, 2.5, 2.5, 2.5, -90, 90), [0, 5]], [[0, 5], [3.5, 5], ...arcPts(3.5, 7.5, 2.5, 2.5, -90, 90), [0, 10]]], // B
  [arcPts(5, 5, 5, 5, -50, -310, 16)], // C
  [[[0, 0], [0, 10]], [[0, 0], [2, 0], ...arcPts(2, 5, 4, 5, -90, 90), [0, 10]]], // D
  [[[6, 0], [0, 0], [0, 10], [6, 10]], [[0, 5], [5, 5]]], // E
  [[[6, 0], [0, 0], [0, 10]], [[0, 5], [5, 5]]], // F
  [[...arcPts(5, 5, 5, 5, -50, -360, 16), [5, 5]]], // G
  [[[0, 0], [0, 10]], [[6, 0], [6, 10]], [[0, 5], [6, 5]]], // H
  [[[3, 0], [3, 10]]], // I, l, 1
  [[[5, 0], [5, 7], ...arcPts(2.5, 7, 2.5, 3, 0, 180)]], // J
  [[[0, 0], [0, 10]], [[6, 0], [0, 6]], [[2, 4], [6, 10]]], // K
  [[[0, 0], [0, 10], [6, 10]]], // L
  [[[0, 10], [0, 0], [3, 6], [6, 0], [6, 10]]], // M
  [[[0, 10], [0, 0], [6, 10], [6, 0]]], // N
  [arcPts(5, 5, 4, 5, 0, 360, 20)], // O, 0
  [[[0, 10], [0, 0], [3, 0], ...arcPts(3, 2.75, 3, 2.75, -90, 90), [0, 5.5]]], // P
  [[[0, 10], [0, 0], [3, 0], ...arcPts(3, 2.75, 3, 2.75, -90, 90), [0, 5.5]], [[2.5, 5.5], [6, 10]]], // R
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
  [[[0, 0], [6, 0], [2, 10]]], // 7
  [[...arcPts(3, 2.5, 2.5, 2.5, 90, 450, 12)], [...arcPts(3, 7.5, 3, 2.5, -90, 270, 12)]], // 8
  [[[3, 0], [3, 10]], [[0, 5], [6, 5]]], // +
  [[[0, 3.5], [6, 3.5]], [[0, 6.5], [6, 6.5]]], // =
  [[[0, 0], [0, 10]], [...arcPts(3, 7, 3, 3, 0, 360, 14)]], // b
  [[[6, 0], [6, 10]], [...arcPts(3, 7, 3, 3, 0, 360, 14)]], // d
  [[[0, 4], [0, 14]], [...arcPts(3, 7, 3, 3, 0, 360, 14)]], // p
  [[[6, 4], [6, 14]], [...arcPts(3, 7, 3, 3, 0, 360, 14)]], // q
  [[[0, 0], [0, 10]], [[0, 7], ...arcPts(3, 7, 3, 3, 180, 360, 8), [6, 10]]], // h
  [[[0, 4], [0, 10]], [[0, 7], ...arcPts(3, 7, 3, 3, 180, 360, 8), [6, 10]]], // n
  [[[0, 4], [0, 10]], [[0, 7], ...arcPts(3, 7, 3, 3, 180, 300, 6)]], // r
  [[[0, 7], [6, 7], ...arcPts(3, 7, 3, 3, 0, -320, 14)]], // e
  [[[0, 0], [3, 6]], [[6, 0], [1, 12]]], // y
].map((strokes) => strokes.map((s) => s.map(([x, y]) => [x * 10, y * 10] as P)));

let latinCache: Sampled[] | null = null;
function latinTemplates(): Sampled[] {
  if (!latinCache)
    latinCache = LATIN.map((strokes) => {
      const pts = strokes.flatMap((s) => sampleStroke(poly(s), 1.5));
      return sampled(normalise(pts));
    });
  return latinCache;
}

/** Strokes as point lists, with per-family sanity checks. Returns null for degenerate glyphs. */
function inspect(g: Glyph, root: boolean, loose: boolean): {pts: P[]; length: number} | null {
  const per = g.map((s) => sampleStroke(s));
  const pts = per.flat();
  // Stay inside the box, clear of the edge (round caps need a margin).
  for (const [x, y] of pts) if (x < 5 || x > 95 || y < 5 || y > 95) return null;
  let length = 0;
  for (const s of per) {
    let l = 0;
    for (let i = 1; i < s.length; i++) l += dist(s[i - 1], s[i]);
    length += l;
  }
  // Strokes must not retrace one another: few points of a stroke lie on another stroke.
  for (let a = 0; a < per.length; a++) {
    const others = per.filter((_, b) => b !== a).flat();
    if (!others.length) break;
    let close = 0;
    for (const p of per[a]) if (others.some((q) => dist(p, q) < 3.2)) close++;
    if (close / per[a].length > (per[a].length < 6 ? 0.9 : 0.34)) return null;
  }
  // Nor retrace themselves (a stroke doubling back on its own path).
  for (const s of per) {
    let close = 0;
    for (let i = 0; i < s.length; i++)
      for (let j = i + 6; j < s.length; j++)
        if (dist(s[i], s[j]) < 2.5) {
          close++;
          break;
        }
    if (close / s.length > 0.25) return null;
  }
  if (!root) return {pts, length};
  const b = bbox(pts);
  if (b.h < 50 || b.w < 26) return null;
  // Balanced: the ink's centre of mass sits near the middle of the box.
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  if (Math.abs(cx - 50) > 14 || Math.abs(cy - 50) > 16) return null;
  if (length < 110 || length > 330) return null;
  // Connectedness for families whose glyphs are single figures (dots and loose strokes aside).
  if (!loose && per.length > 1) {
    for (let a = 0; a < per.length; a++) {
      if (per[a].length < 4) continue;
      const touches = per.some((o, b) => b !== a && o.some((q) => per[a].some((p) => dist(p, q) < 4)));
      if (!touches) return null;
    }
  }
  return {pts, length};
}

function looksLatin(pts: P[]): boolean {
  const s = sampled(normalise(pts));
  return latinTemplates().some((t) => dissim(s, t) < 0.2);
}

const MIN_DISSIM = 0.3; // at least 30% of one glyph's ink has no counterpart in the other
const MIN_MIRROR = 0.18; // and a glyph is not just another glyph flipped

function accept(cand: Sampled, have: Sampled[], min: number) {
  let worst = 1;
  for (const h of have) {
    const d = Math.min(dissim(cand, h), dissim(cand, h, true) + (min - MIN_MIRROR));
    if (d < worst) worst = d;
  }
  return worst;
}

/**
 * Generate a script for one language. Deterministic in `seed`.
 * Roots have 2-4 strokes and fill the box; affixes have 1-2 strokes and are drawn small.
 */
export function generateScript(seed: number, counts: {roots: number; affixes: number}): {style: ScriptStyle; roots: GlyphShape[]; affixes: GlyphShape[]} {
  const rng = new Rng(seed ^ 0x5c1e7);
  const style = makeStyle(rng.fork(1));
  const fam = FAMILIES[style.family];
  const gr = rng.fork(2);

  const pick = (n: number, root: boolean, have: Sampled[]): GlyphShape[] => {
    const out: GlyphShape[] = [];
    for (let i = 0; i < n; i++) {
      let best: {g: Glyph; s: Sampled; score: number} | null = null;
      for (let attempt = 0; attempt < 120; attempt++) {
        const g = root ? fam.root(gr, style) : fam.affix(gr, style);
        if (root ? g.length < 2 || g.length > 4 : g.length < 1 || g.length > 2) continue;
        const info = inspect(g, root, fam.loose);
        if (!info) continue;
        if (root && looksLatin(info.pts)) continue;
        const s = sampled(info.pts);
        const score = accept(s, have, root ? MIN_DISSIM : 0.25);
        if (!best || score > best.score) best = {g, s, score};
        if (score >= (root ? MIN_DISSIM : 0.25)) break;
      }
      if (!best) throw new Error(`script: could not build a ${root ? 'root' : 'affix'} glyph for seed ${seed}`);
      have.push(best.s);
      out.push({strokes: best.g.map(toPath)});
    }
    return out;
  };

  const have: Sampled[] = [];
  const roots = pick(counts.roots, true, have);
  const affixes = pick(counts.affixes, false, have);
  return {style, roots, affixes};
}

/** Exposed for tests and tools: the dissimilarity of two glyphs as the generator measures it. */
export function glyphDissimilarity(a: GlyphShape, b: GlyphShape): number {
  return dissim(sampled(glyphPoints(a)), sampled(glyphPoints(b)));
}

/** Sample a GlyphShape's paths back into points (parses only what this module emits). */
export function glyphPoints(g: GlyphShape): P[] {
  return g.strokes.flatMap((d) => sampleStroke(parsePath(d)));
}

function parsePath(d: string): Stroke {
  const tok = d.trim().split(/\s+/);
  let i = 0;
  const num = () => Number(tok[i++]);
  const p = (): P => [num(), num()];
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

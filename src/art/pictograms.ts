/**
 * Glossa's picture language: one hand-drawn pictogram per noun and one icon per verb.
 *
 * Style (Isotype, after Neurath and Arntz, drawn fresh for Glossa):
 *  - Solid, flat silhouettes in `currentColor` on a 100 x 100 grid. No outlines, no shading, no
 *    eyes or inner detail except a few knock-outs that carry identity (fish eye, house door).
 *  - Animals in profile facing RIGHT (the direction of action in a scene); people frontal.
 *  - Everything stands on one ground line, y = GROUND, so a scene can line figures up and their
 *    sizes compare honestly. Units share one size, as in Isotype: an egg is drawn as large as a
 *    horse, because size in a scene means the adjective big/small and nothing else.
 *  - Defining features are exaggerated so the set separates at 28 px: the cat SITS (pointed ears,
 *    curled tail), the dog stands with a long snout, floppy ear and raised tail, the horse is tall
 *    with an arched neck, mane and hanging tail, the bear is a low hump with a round ear and no tail.
 *
 * Verb icons are bolder abstract signs (eye, jaws, chevrons, load-on-hand, Zz, notes). Scenes set
 * them inside a ring so the player learns "ring = the action".
 *
 * Every fragment uses only fills (no strokes), so a scene can dilate it for overlap knock-outs.
 * Non-zero paths are wound clockwise throughout (helpers enforce it; hand-written sub-paths were
 * checked), so overlapping parts of one path never cancel into accidental holes.
 */
import {NOUNS, VERBS, type Noun, type Verb} from '../core/types';

/** Feet and hulls rest on this line of the 100 x 100 grid. */
export const GROUND = 94;

export type Pictogram = {
  /** SVG elements (no wrapper) drawn in the 100 x 100 box; they inherit fill from their parent. */
  body: string;
  /** Tight horizontal extent of the drawing [x0, x1] in box units, for laying out scenes. */
  span: [number, number];
  /** Top of the drawing in box units. */
  top: number;
  /**
   * How plural copies step back, as fractions of [figure width, unit size]. Default [0.42, 0.1];
   * the coiled snake and the fish step up more so their three heads stay countable.
   */
  stack?: [number, number];
};

// ---- tiny path helpers (numbers are box units) ----------------------------------------------

const f = (n: number) => +n.toFixed(2);
/** Closed circle as a path sub-path (for even-odd knock-outs). */
const circ = (cx: number, cy: number, r: number) => `M${f(cx - r)} ${f(cy)}a${r} ${r} 0 1 1 ${f(2 * r)} 0a${r} ${r} 0 1 1 ${f(-2 * r)} 0Z`;
/** Closed ellipse sub-path. */
const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${f(cx - rx)} ${f(cy)}a${rx} ${ry} 0 1 1 ${f(2 * rx)} 0a${rx} ${ry} 0 1 1 ${f(-2 * rx)} 0Z`;
/** Rounded rectangle sub-path. */
const rr = (x: number, y: number, w: number, h: number, r: number) => {
  r = Math.min(r, w / 2, h / 2);
  return `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${f(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${f(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
};
/**
 * Polygon sub-path from x,y pairs, always wound clockwise on screen. Every helper winds the same
 * way, so overlapping parts of one non-zero path add up instead of cancelling into holes.
 */
const poly = (...p: number[]) => {
  let area = 0;
  for (let i = 0; i < p.length; i += 2) area += p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1];
  if (area < 0) {
    const r: number[] = [];
    for (let i = p.length - 2; i >= 0; i -= 2) r.push(p[i], p[i + 1]);
    p = r;
  }
  return `M${p.slice(0, 2).join(' ')}L${p.slice(2).join(' ')}Z`;
};
/**
 * A thick round-capped stroke along a polyline, as a FILLED outline (so every pictogram is fills
 * only). Joints are covered by circles; good enough for limbs, stems and tails.
 */
const limb = (w: number, ...p: number[]) => {
  const out: string[] = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [x1, y1, x2, y2] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = (-(y2 - y1) / len) * (w / 2);
    const ny = ((x2 - x1) / len) * (w / 2);
    out.push(poly(f(x1 + nx), f(y1 + ny), f(x2 + nx), f(y2 + ny), f(x2 - nx), f(y2 - ny), f(x1 - nx), f(y1 - ny)));
  }
  for (let i = 0; i + 1 < p.length; i += 2) out.push(circ(p[i], p[i + 1], w / 2));
  return out.join('');
};
/** A curved band of width w following a cubic Bézier, sampled into a limb. */
const band = (w: number, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, n = 12) => {
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push(
      u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
      u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
    );
  }
  return limb(w, ...pts.map(f));
};
const P = (d: string, evenodd = false) => `<path d="${d}"${evenodd ? ' fill-rule="evenodd"' : ''}/>`;

// ---- nouns -----------------------------------------------------------------------------------

export const NOUN_ART: Record<Noun, Pictogram> = {
  // Perched songbird: round body tipped up, big head, sharp beak, wedge tail, stick legs.
  bird: {
    body: P(
      ell(46, 58, 25, 17) +
        circ(67, 39, 13) +
        poly(76, 32, 95, 41, 76, 47) +
        poly(28, 58, 4, 70, 9, 79, 34, 70) +
        limb(4, 42, 70, 40, 92) +
        limb(4, 53, 70, 55, 92) +
        limb(3.5, 33, 92.5, 46, 92.5) +
        limb(3.5, 48, 92.5, 61, 92.5),
    ),
    span: [4, 95],
    top: 26,
  },
  // Fish: lens body with a knocked-out eye, forked tail, dorsal fin. Swims just above the ground.
  fish: {
    body:
      P(`M94 58C82 35 52 31 28 54L28 62C52 85 82 81 94 58Z` + circ(80, 54, 4), true) +
      P(poly(6, 36, 31, 58, 6, 80, 14, 58) + poly(44, 41, 58, 26, 68, 38)),
    span: [6, 94],
    top: 26,
    stack: [0.4, 0.24],
  },
  // Cat SITTING upright: haunch, straight chest, round head with two tall pointed ears, tail
  // curling up off the ground behind it.
  cat: {
    body: P(
      `M22 94C20 76 30 58 50 52C60 49 68 54 70 64L72 94Z` +
        circ(38, 80, 15) +
        rr(60, 60, 12, 34, 4) +
        circ(63, 38, 15) +
        poly(49, 33, 50, 9, 63, 24) +
        poly(64, 24, 78, 9, 78, 34) +
        band(7, 26, 91, 6, 91, 2, 70, 12, 58),
    ),
    span: [2, 78],
    top: 9,
  },
  // Dog STANDING: level body, four legs, head up with a long blunt snout, floppy ear, tail up.
  dog: {
    body: P(
      rr(20, 46, 52, 22, 11) +
        rr(21, 58, 8, 36, 3.5) +
        rr(33, 58, 8, 36, 3.5) +
        rr(53, 58, 8, 36, 3.5) +
        rr(64, 58, 8, 36, 3.5) +
        poly(57, 52, 65, 28, 80, 32, 73, 58) +
        ell(73, 30, 11, 10) +
        rr(76, 27, 20, 12, 5) +
        `M68 34C67 42 63 47 59 45C56 32 59 22 64 21Z` +
        band(6, 23, 50, 14, 46, 10, 34, 15, 23),
    ),
    span: [10, 96],
    top: 20,
  },
  // Horse: tall legs, long arched neck with a jagged mane, long head angled down, hanging tail.
  horse: {
    body: P(
      rr(14, 40, 58, 24, 12) +
        rr(16, 56, 6.5, 38, 3) +
        rr(27, 56, 6.5, 38, 3) +
        rr(57, 56, 6.5, 38, 3) +
        rr(66, 56, 6.5, 38, 3) +
        poly(54, 46, 66, 14, 82, 16, 74, 56) +
        `M68 10L80 8L96 29C97 34 94 37 89 36L74 28Z` +
        poly(70, 11, 72, 1, 78, 9) +
        poly(68, 10, 60, 17, 64, 19, 56, 27, 60, 29, 52, 38, 56, 40, 50, 48, 58, 46) +
        `M22 53C14 62 10 74 7 84C3 64 6 47 18 43Z`,
    ),
    span: [3, 96],
    top: 1,
  },
  // Snake: coiled on the ground in two layers, body rearing up in an S, head right, forked tongue.
  snake: {
    body: P(
      limb(11, 86, 88.5, 36, 88.5) +
        band(11, 36, 88.5, 14, 88.5, 14, 68, 36, 68) +
        limb(11, 36, 68, 56, 68) +
        band(11, 56, 68, 80, 68, 80, 44, 56, 44) +
        band(10, 56, 44, 36, 44, 38, 24, 58, 24) +
        ell(64, 24, 12, 8.5) +
        limb(2.2, 75, 26, 84, 26, 89, 22) +
        limb(2.2, 84, 26, 89, 30),
    ),
    span: [14, 90],
    top: 15,
    stack: [0.4, 0.14],
  },
  // Child, frontal: large head with hair bunches tied out at the sides, short tunic, stubby arms and legs.
  child: {
    body: P(
      circ(50, 25, 14) +
        `M37 27C34 30 30 31 26 30C25 22 30 18 37 21Z` +
        `M63 21C70 18 75 22 74 30C70 31 66 30 63 27Z` +
        `M38 41H62Q67 41 67 46L69 70H31L33 46Q33 41 38 41Z` +
        limb(7.5, 31, 46, 25, 64) +
        limb(7.5, 69, 46, 75, 64) +
        rr(36, 66, 11, 28, 4) +
        rr(53, 66, 11, 28, 4),
    ),
    span: [21, 79],
    top: 10,
  },
  // Woman, frontal: small head with a bun, slim neck, long A-line dress, arms along the dress.
  woman: {
    body: P(
      circ(50, 17, 10) +
        circ(50, 4.5, 5) +
        rr(46.5, 24, 7, 8, 2) +
        `M41 30H59Q63 30 64 34L77 80H23L36 34Q37 30 41 30Z` +
        limb(6.5, 37, 34, 29, 62) +
        limb(6.5, 63, 34, 71, 62) +
        rr(40, 78, 7, 16, 3) +
        rr(53, 78, 7, 16, 3),
    ),
    span: [23, 77],
    top: 0,
  },
  // Frog crouching: low back, big thigh, bulging eye on top, front leg braced, wide flat feet.
  frog: {
    body: P(
      `M14 86C12 66 34 46 60 40C78 36 92 44 95 56C97 66 88 72 76 72L34 90Z` +
        circ(64, 36, 11) +
        ell(36, 72, 21, 15) +
        rr(10, 87, 46, 7, 3.5) +
        limb(8, 72, 62, 78, 90) +
        rr(68, 87, 24, 7, 3.5),
    ),
    span: [10, 96],
    top: 25,
  },
  // Bear: one heavy hump, head held low and forward, small round ear, short snout, thick legs.
  bear: {
    body: P(
      `M10 76C8 54 22 38 44 36C54 28 68 32 74 44L80 56L82 76Z` +
        ell(80, 56, 12, 11) +
        rr(84, 54, 12, 10, 4.5) +
        circ(75, 44, 5.5) +
        rr(12, 60, 15, 34, 5) +
        rr(31, 62, 12, 32, 5) +
        rr(53, 62, 12, 32, 5) +
        rr(67, 60, 14, 34, 5),
    ),
    span: [8, 96],
    top: 32,
  },
  // Tree: round crown of four lobes on a short, flared trunk.
  tree: {
    body: P(circ(50, 28, 22) + circ(31, 43, 18) + circ(69, 43, 18) + circ(50, 51, 19) + `M45 60H55L56 86Q57 92 63 94H37Q43 92 44 86Z`),
    span: [13, 87],
    top: 6,
  },
  // Flower: a daisy (six petals round an open centre and a dot) on a stem with two leaves.
  flower: {
    body: P(
      [0, 1, 2, 3, 4, 5]
        .map((i) => circ(50 + 15 * Math.cos((i * Math.PI) / 3 - Math.PI / 2), 30 + 15 * Math.sin((i * Math.PI) / 3 - Math.PI / 2), 8.6))
        .join('') +
        circ(50, 30, 5) +
        rr(48, 45, 4, 49, 2) +
        `M50 80C40 82 28 80 20 70C28 66 42 66 50 80Z` +
        `M50 70C58 56 72 56 80 60C72 70 60 72 50 70Z`,
    ),
    span: [20, 80],
    top: 6,
  },
  // Apple: two-lobed fruit with a dimple, short stem, one leaf.
  apple: {
    body: P(
      `M50 36C60 26 84 28 84 56C84 80 66 96 50 90C34 96 16 80 16 56C16 28 40 26 50 36Z` +
        limb(4.5, 50, 36, 54, 18) +
        `M55 24C62 11 76 12 82 16C75 26 63 28 55 24Z`,
    ),
    span: [16, 84],
    top: 11,
  },
  // Egg: smooth upright oval, narrower on top, with a gloss knock-out to tell it from a stone.
  egg: {
    body: P(
      `M50 14C70 14 80 48 80 66C80 83 67 94 50 94C33 94 20 83 20 66C20 48 30 14 50 14Z` + `M35 46C37 36 41 30 45 27C42 34 40 41 39 50Z`,
      true,
    ),
    span: [20, 80],
    top: 14,
  },
  // Stone: a broad faceted boulder with two crack knock-outs.
  stone: {
    body: P(
      poly(6, 94, 10, 70, 24, 52, 48, 40, 74, 44, 90, 60, 95, 94) +
        poly(47, 43, 51, 43, 45, 64, 55, 92, 51, 92, 41, 64) +
        poly(72, 47, 75, 47, 70, 62, 79, 72, 76, 73, 67, 62),
      true,
    ),
    span: [6, 95],
    top: 40,
  },
  // Boat: sailing boat, two triangular sails on a mast over a deep hull.
  boat: {
    body: P(
      `M4 70H96L82 92Q80 94 76 94H24Q20 94 18 92Z` + rr(47.5, 6, 5, 64, 1.5) + poly(55, 10, 55, 64, 88, 64) + poly(45, 20, 45, 64, 16, 64),
    ),
    span: [4, 96],
    top: 6,
  },
  // House: pitched roof with eaves and chimney; door and two windows knocked out of the walls.
  house: {
    body:
      P(poly(4, 52, 50, 10, 96, 52) + rr(66, 16, 10, 26, 1)) +
      P(`M16 48H84V94H16Z` + rr(42, 64, 16, 30, 0) + rr(23, 58, 12, 12, 0) + rr(65, 58, 12, 12, 0), true),
    span: [4, 96],
    top: 10,
  },
  // Star: five points, set high as if in the sky but resting on the same baseline unit.
  star: {
    body: P(
      poly(
        ...Array.from({length: 10}, (_, i) => {
          const r = i % 2 ? 18 : 44;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          return [f(50 + r * Math.cos(a)), f(52 + r * Math.sin(a))];
        }).flat(),
      ),
    ),
    span: [8, 92],
    top: 8,
  },
};

// ---- verbs -----------------------------------------------------------------------------------

/** Verb icons, drawn bold so they survive inside the small ring of a scene. */
export const VERB_ART: Record<Verb, {body: string}> = {
  // An eye: almond, open iris ring, solid pupil.
  see: {body: P(`M4 50Q50 2 96 50Q50 98 4 50Z` + circ(50, 50, 20) + circ(50, 50, 10), true)},
  // Jaws closing: a head-on bite, upper and lower jaw with teeth, mouth open to the right.
  eat: {
    body: P(
      `M50 50L94 30A46 46 0 1 0 94 70Z` +
        poly(60, 46, 68, 42.5, 66, 52) +
        poly(72, 40.5, 80, 37, 78, 47) +
        poly(60, 54, 68, 57.5, 66, 48) +
        poly(72, 59.5, 80, 63, 78, 53),
      true,
    ),
  },
  // Pursuit: speed lines trailing a double chevron pointing right.
  chase: {
    body: P(
      limb(7, 6, 30, 26, 30) +
        limb(7, 2, 50, 26, 50) +
        limb(7, 6, 70, 26, 70) +
        limb(11, 38, 22, 62, 50, 38, 78) +
        limb(11, 64, 22, 88, 50, 64, 78),
    ),
  },
  // A load to carry: a case with a handle, lifted (motion ticks underneath).
  carry: {
    body:
      P(rr(10, 30, 80, 50, 7) + `M32 32V20Q32 10 42 10H58Q68 10 68 20V32H59V20H41V32Z`) +
      P(limb(7, 22, 92, 34, 92) + limb(7, 44, 92, 56, 92) + limb(7, 66, 92, 78, 92)),
  },
  // Sleep: a large Z and a small z rising.
  sleep: {
    body: P(`M8 44H52V54L24 86H52V96H8V86L36 54H8Z` + `M58 8H92V16L71 40H92V48H58V40L79 16H58Z`),
  },
  // Song: two beamed eighth notes.
  sing: {
    body: P(ell(26, 78, 15, 11) + ell(74, 70, 15, 11) + rr(34, 16, 7, 62, 2) + rr(82, 8, 7, 62, 2) + `M34 16L89 6V22L34 32Z`),
  },
};

export type ArtKey = Noun | Verb;

/** True when `k` names a noun (all nouns and verbs have distinct names). */
export const isNoun = (k: ArtKey): k is Noun => (NOUNS as readonly string[]).includes(k);

/**
 * A standalone `<svg>` for one noun or verb (glossary chips, candidate lists). It is square,
 * scales with CSS, and takes its colour from the surrounding text colour.
 */
export function pictogramSvg(k: ArtKey, opts: {size?: number; title?: string; className?: string} = {}): string {
  const body = isNoun(k) ? NOUN_ART[k].body : VERB_ART[k].body;
  const size = opts.size !== undefined ? ` width="${opts.size}" height="${opts.size}"` : '';
  const cls = opts.className ? ` class="${opts.className}"` : '';
  const a11y = opts.title ? ` role="img"><title>${escapeXml(opts.title)}</title>` : ` aria-hidden="true">`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${size}${cls} fill="currentColor"${a11y}${body}</svg>`;
}

export const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Every key that must have art (used by tests and the contact sheet). */
export const ALL_ART: ArtKey[] = [...NOUNS, ...VERBS];

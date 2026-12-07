/**
 * Scenes: the picture of what a sentence means, composed from pictograms.
 *
 * Grammar of a scene (the player learns it once and it never changes):
 *  - The SUBJECT stands on the left, the OBJECT on the right, the VERB in a ring between them, and
 *    an arrow runs from subject to object through the ring. Intransitive scenes have no arrow and
 *    no object: the ring sits just after the subject.
 *  - PLURAL is three of the thing, staggered back and up, each copy cut cleanly out of the one
 *    behind it. Singular is one.
 *  - BIG and SMALL are scale. Every scene shares one fixed coordinate system and one ground line, so
 *    a "big" bird in one tablet is the same size as a "big" bird in any other.
 *  - PAST draws an hourglass in the top-left corner and a dotted frame round the scene.
 *    Present is unmarked.
 *
 * The output is a self-contained SVG string in `currentColor`, scalable through its viewBox.
 * Parts carry classes (scene-subj, scene-verb, scene-obj, scene-past) so the UI can highlight them.
 */
import {english} from '../core/realize';
import type {Meaning, NP, Verb} from '../core/types';
import {escapeXml, GROUND, NOUN_ART, VERB_ART} from './pictograms';

/** Scene coordinate system (viewBox). About 3.3 : 1, the shape of a tablet's picture panel. */
export const SCENE_W = 460;
export const SCENE_H = 140;
/** Ground line of the scene; every figure's feet rest on it. */
const GY = 128;
/** Rendered height of one 100-unit pictogram box for each size. Big/default/small ~ 1.6 : 1 : 0.58. */
export const UNIT = {small: 36, default: 62, big: 100} as const;
/** Verb ring radius and its centre height (about the middle of a default-size figure). */
const RING = 21;
const CY = GY - 34;
/** Space between a group and the ring (room for the arrow). */
const GAP = 24;

let sceneCounter = 0;

type Placed = {left: number; right: number; svg: string; defs: string; top: number; head?: [number, number]};

/**
 * Lay out one noun phrase with its front (rightmost) copy's box at x = `frontX`.
 * Returns the SVG plus its true horizontal extent so arrows can meet it.
 */
function placeNP(np: NP, frontX: number, id: string): Placed {
  const art = NOUN_ART[np.noun];
  const s = UNIT[np.adj ?? 'default'];
  const k = s / 100;
  const n = np.plural ? 3 : 1;
  const w = (art.span[1] - art.span[0]) * k;
  const stepX = 0.52 * w;
  const stepY = 0.1 * s;
  const y0 = GY - GROUND * k;
  // Copy 0 is in front (right, lowest); copies 1 and 2 step back to the left and up.
  const at = (i: number) => `translate(${r(frontX - i * stepX)} ${r(y0 - i * stepY)}) scale(${r(k, 4)})`;
  let defs = `<g id="${id}-u">${art.body}</g>`;
  let svg = '';
  for (let i = n - 1; i >= 0; i--) {
    const fronts = Array.from({length: i}, (_, j) => `<use href="#${id}-u" transform="${at(j)}"/>`).join('');
    if (fronts) {
      // Knock the copies in front (slightly dilated) out of this one, so overlaps read as layers
      // whatever the background colour is.
      defs +=
        `<mask id="${id}-m${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}">` +
        `<rect width="${SCENE_W}" height="${SCENE_H}" fill="#fff"/>` +
        `<g fill="#000" filter="url(#${id}-dil)">${fronts}</g></mask>`;
      svg += `<g mask="url(#${id}-m${i})"><use href="#${id}-u" transform="${at(i)}"/></g>`;
    } else {
      svg += `<use href="#${id}-u" transform="${at(i)}"/>`;
    }
  }
  if (n > 1) defs += `<filter id="${id}-dil" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" filterUnits="userSpaceOnUse"><feMorphology operator="dilate" radius="2.4"/></filter>`;
  return {
    left: frontX + art.span[0] * k - (n - 1) * stepX,
    right: frontX + art.span[1] * k,
    top: y0 + art.top * k - (n - 1) * stepY,
    head: art.head ? [frontX + art.head[0] * k, y0 + art.head[1] * k] : undefined,
    svg,
    defs,
  };
}

/** Horizontal geometry of a noun phrase, in scene units, relative to its front copy's box. */
function npGeom(np: NP): {k: number; step: number; spanL: number; spanR: number; width: number} {
  const art = NOUN_ART[np.noun];
  const k = UNIT[np.adj ?? 'default'] / 100;
  const step = np.plural ? 0.52 * (art.span[1] - art.span[0]) * k : 0;
  const spanL = art.span[0] * k - 2 * step; // left edge of the back-most copy
  const spanR = art.span[1] * k;
  return {k, step, spanL, spanR, width: spanR - spanL};
}

const r = (n: number, d = 2) => +n.toFixed(d);

/** The verb in its ring, centred at (cx, CY). */
function verbRing(v: Verb, cx: number): string {
  const icon = 25;
  return (
    `<circle cx="${r(cx)}" cy="${CY}" r="${RING}" fill="none" stroke="currentColor" stroke-width="2.6"/>` +
    `<g transform="translate(${r(cx - icon / 2)} ${r(CY - icon / 2)}) scale(${icon / 100})">${VERB_ART[v].body}</g>`
  );
}

/** Hourglass in the top-left corner plus a dotted frame: the past-time marker. */
function pastMarker(): string {
  const x = 14;
  const y = 12;
  return (
    `<rect x="3" y="3" width="${SCENE_W - 6}" height="${SCENE_H - 6}" rx="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0.1 7"/>` +
    `<g transform="translate(${x} ${y})">` +
    // frame bars
    `<rect x="0" y="0" width="20" height="3.6" rx="1.2"/><rect x="0" y="26.4" width="20" height="3.6" rx="1.2"/>` +
    // glass outline with sand: top bulb nearly empty, bottom bulb full (time has passed)
    `<path d="M3 3.6H17V7C17 11 13 13 11.4 15C13 17 17 19 17 23V26.4H3V23C3 19 7 17 8.6 15C7 13 3 11 3 7Z" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<path d="M5 26.4C5 22 8 20.5 10 19.5C12 20.5 15 22 15 26.4Z"/><path d="M9.2 9.6H10.8V18H9.2Z"/>` +
    `</g>`
  );
}

/** Three short speed lines trailing a group (chase). */
function speedLines(left: number, top: number): string {
  const h = GY - top;
  return [0.3, 0.52, 0.74]
    .map((t, i) => {
      const y = r(GY - h * t);
      const x2 = r(left - 5 - (i % 2) * 3);
      return `<path d="M${r(x2 - 18 + i * 2)} ${y}H${x2}" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`;
    })
    .join('');
}

/**
 * Build the scene for a meaning.
 * @param opts.size  rendered width in px (height follows the 460 : 140 viewBox); omit to fill the container
 * @param opts.title include an accessible `<title>` with the English sentence
 */
export function sceneSvg(m: Meaning, opts: {size?: number; title?: boolean} = {}): string {
  const id = `gs${++sceneCounter}`;
  const cx = SCENE_W / 2;
  const parts: string[] = [];
  let defs = '';

  if (m.obj) {
    // Subject group ends GAP before the ring; object group starts GAP after it.
    const subj = placeNP(m.subj, cx - RING - GAP - npGeom(m.subj).spanR, `${id}s`);
    const obj = placeNP(m.obj, cx + RING + GAP - npGeom(m.obj).spanL, `${id}o`);
    defs += subj.defs + obj.defs;
    parts.push(`<g class="scene-subj">${subj.svg}</g>`);
    if (m.verb === 'chase') parts.push(`<g class="scene-verb-cue">${speedLines(subj.left, subj.top)}</g>`);
    // Arrow: two segments either side of the ring, head pointing at the object.
    const a1 = subj.right + 6;
    const a2 = cx - RING - 5;
    const b1 = cx + RING + 5;
    const b2 = obj.left - 5;
    const dotted = m.verb === 'see';
    const line = (x1: number, x2: number) =>
      x2 - x1 > 2
        ? `<path d="M${r(x1)} ${CY}H${r(x2)}" fill="none" stroke="currentColor" stroke-width="${dotted ? 3.2 : 2.6}" stroke-linecap="round"${dotted ? ' stroke-dasharray="0.1 6.5"' : ''}/>`
        : '';
    const head = `<path d="M${r(b2 + 1)} ${CY}L${r(b2 - 9)} ${CY - 6.5}L${r(b2 - 7)} ${CY}L${r(b2 - 9)} ${CY + 6.5}Z"/>`;
    parts.push(`<g class="scene-verb">${line(a1, a2)}${verbRing(m.verb, cx)}${line(b1, b2 - 6)}${head}</g>`);
    parts.push(`<g class="scene-obj">${obj.svg}</g>`);
  } else {
    // Intransitive: [subject][gap][ring], centred as a pair.
    const g = npGeom(m.subj);
    const left = cx - (g.width + 16 + 2 * RING) / 2;
    const subj = placeNP(m.subj, left - g.spanL, `${id}s`);
    defs += subj.defs;
    parts.push(`<g class="scene-subj">${subj.svg}</g>`);
    parts.push(`<g class="scene-verb">${verbRing(m.verb, subj.right + 16 + RING)}</g>`);
  }

  const ground = `<path d="M10 ${GY + 1.5}H${SCENE_W - 10}" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.28"/>`;
  const past = m.past ? `<g class="scene-past">${pastMarker()}</g>` : '';
  const size = opts.size !== undefined ? ` width="${opts.size}" height="${r((opts.size * SCENE_H) / SCENE_W)}"` : '';
  const a11y = opts.title ? ` role="img"><title>${escapeXml(english(m))}</title>` : ` aria-hidden="true">`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_W} ${SCENE_H}"${size} fill="currentColor" class="scene"${a11y}` +
    `<defs>${defs}</defs>${ground}${past}${parts.join('')}</svg>`
  );
}

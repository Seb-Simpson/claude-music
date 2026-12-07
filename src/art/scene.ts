/**
 * Scenes: the picture of what a sentence means, composed from pictograms.
 *
 * Grammar of a scene (the player learns it once and it never changes):
 *  - The SUBJECT stands on the left, the OBJECT on the right, the VERB in a ring between them, and
 *    an arrow runs from subject to object through the ring. Intransitive scenes have no arrow and
 *    no object: the ring sits just after the subject.
 *    Two verbs add a cue: SEE draws the arrow as a dotted sight line; CHASE trails speed lines.
 *  - PLURAL is three of the thing, staggered back and up, each copy cut cleanly out of the one
 *    behind it. Singular is one.
 *  - BIG and SMALL are scale. Every scene shares one fixed coordinate system and one ground line, so
 *    a "big" bird in one tablet is the same size as a "big" bird in any other.
 *  - PAST draws an hourglass above the verb ring and a dotted frame round the scene.
 *    Present is unmarked.
 *
 * The output is a self-contained SVG string in `currentColor`, scalable through its viewBox.
 * Parts carry classes (scene-subj, scene-verb, scene-verb-cue, scene-obj, scene-past) so the UI can
 * highlight them. Ids inside are unique per call, so any number of scenes can share a page.
 */
import {english} from '../core/realize';
import type {Meaning, NP, Verb} from '../core/types';
import {escapeXml, GROUND, NOUN_ART, VERB_ART} from './pictograms';

/** Scene coordinate system (viewBox). About 3.6 : 1, the shape of a tablet's picture panel. */
export const SCENE_W = 500;
export const SCENE_H = 140;
/** Ground line of the scene; every figure's feet rest on it. */
export const GY = 128;
/** Rendered height of one 100-unit pictogram box for each size. Big/default/small = 1.5 : 1 : 0.56. */
export const UNIT = {small: 38, default: 68, big: 102} as const;
/** Verb ring radius and its centre height (about the middle of a default-size figure). */
export const RING = 21;
const CY = GY - 36;
/** Space between a group and the ring (room for the arrow). */
const GAP = 20;
/** Space between an intransitive subject and its ring. */
const INTRANS_GAP = 16;
/** Default step between plural copies: [fraction of figure width, fraction of unit size]. */
const STACK: [number, number] = [0.42, 0.1];

let sceneCounter = 0;

/** Where one noun phrase sits in the scene (scene units). */
export type GroupBox = {
  /** x of the front (rightmost) copy's 100-unit box, and the box scale. */
  frontX: number;
  k: number;
  /** Offset from one plural copy to the next one behind it. */
  stepX: number;
  stepY: number;
  copies: 1 | 3;
  /** Ink extent of the whole group. */
  left: number;
  right: number;
  top: number;
};

/** The geometry of a scene, separate from drawing it (so layout can be tested). */
export type SceneLayout = {subj: GroupBox; obj?: GroupBox; ringX: number};

function groupAt(np: NP, frontX: number): GroupBox {
  const art = NOUN_ART[np.noun];
  const s = UNIT[np.adj ?? 'default'];
  const k = s / 100;
  const copies = np.plural ? 3 : 1;
  const [fx, fy] = art.stack ?? STACK;
  const stepX = fx * (art.span[1] - art.span[0]) * k;
  const stepY = fy * s;
  const y0 = GY - GROUND * k;
  return {
    frontX,
    k,
    stepX,
    stepY,
    copies,
    left: frontX + art.span[0] * k - (copies - 1) * stepX,
    right: frontX + art.span[1] * k,
    top: y0 + art.top * k - (copies - 1) * stepY,
  };
}

/**
 * Transitive: the subject group ends GAP before the ring at the centre, the object group starts
 * GAP after it. Intransitive: [subject][gap][ring] is centred as a pair.
 */
export function sceneLayout(m: Meaning): SceneLayout {
  const cx = SCENE_W / 2;
  const probe = groupAt(m.subj, 0);
  if (m.obj) {
    const o = groupAt(m.obj, 0);
    return {subj: groupAt(m.subj, cx - RING - GAP - probe.right), obj: groupAt(m.obj, cx + RING + GAP - o.left), ringX: cx};
  }
  const width = probe.right - probe.left;
  const subj = groupAt(m.subj, cx - (width + INTRANS_GAP + 2 * RING) / 2 - probe.left);
  return {subj, ringX: subj.right + INTRANS_GAP + RING};
}

/** Draw a placed group: three copies are drawn back to front, each cut out of the one behind. */
function drawGroup(np: NP, g: GroupBox, id: string): {svg: string; defs: string} {
  const y0 = GY - GROUND * g.k;
  const at = (i: number) => `translate(${r(g.frontX - i * g.stepX)} ${r(y0 - i * g.stepY)}) scale(${r(g.k, 4)})`;
  let defs = `<g id="${id}-u">${NOUN_ART[np.noun].body}</g>`;
  let svg = '';
  for (let i = g.copies - 1; i >= 0; i--) {
    const fronts = Array.from({length: i}, (_, j) => `<use href="#${id}-u" transform="${at(j)}"/>`).join('');
    if (fronts) {
      // Knock the copies in front (slightly dilated) out of this one, so overlaps read as layers
      // on any background colour.
      defs +=
        `<mask id="${id}-m${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}">` +
        `<rect width="${SCENE_W}" height="${SCENE_H}" fill="#fff"/>` +
        `<g fill="#000" filter="url(#${id}-dil)">${fronts}</g></mask>`;
      svg += `<g mask="url(#${id}-m${i})"><use href="#${id}-u" transform="${at(i)}"/></g>`;
    } else {
      svg += `<use href="#${id}-u" transform="${at(i)}"/>`;
    }
  }
  if (g.copies > 1)
    defs += `<filter id="${id}-dil" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" filterUnits="userSpaceOnUse"><feMorphology operator="dilate" radius="2.4"/></filter>`;
  return {svg, defs};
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

/** Hourglass above the verb ring plus a dotted frame round the scene: the past-time marker. */
function pastMarker(ringX: number): string {
  // The hourglass stands above the verb ring (tense belongs to the verb), a space no figure uses.
  const x = ringX - 10;
  const y = CY - RING - 40;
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

/** How far chase's speed lines reach left of the subject group. */
export const SPEED_REACH = 22;

/** Three short speed lines trailing a group (chase). */
function speedLines(left: number, top: number): string {
  const h = GY - top;
  return [0.3, 0.52, 0.74]
    .map((t, i) => {
      const y = r(GY - h * t);
      const x2 = r(left - 5 - (i % 2) * 3);
      return `<path d="M${r(x2 - 14 + i * 2)} ${y}H${x2}" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`;
    })
    .join('');
}

/**
 * Build the scene for a meaning.
 * @param opts.size  rendered width in px (height follows the 500 : 140 viewBox); omit to fill the container
 * @param opts.title include an accessible `<title>` with the English sentence
 */
export function sceneSvg(m: Meaning, opts: {size?: number; title?: boolean} = {}): string {
  const id = `gs${++sceneCounter}`;
  const L = sceneLayout(m);
  const parts: string[] = [];
  const subj = drawGroup(m.subj, L.subj, `${id}s`);
  let defs = subj.defs;
  parts.push(`<g class="scene-subj">${subj.svg}</g>`);

  if (m.obj && L.obj) {
    const obj = drawGroup(m.obj, L.obj, `${id}o`);
    defs += obj.defs;
    if (m.verb === 'chase') parts.push(`<g class="scene-verb-cue">${speedLines(L.subj.left, L.subj.top)}</g>`);
    // Arrow: two segments either side of the ring, head pointing at the object. "See" is a
    // dotted sight line; every other verb a solid stroke.
    const [a1, a2, b1, b2] = [L.subj.right + 6, L.ringX - RING - 5, L.ringX + RING + 5, L.obj.left - 5];
    const dotted = m.verb === 'see';
    const line = (x1: number, x2: number) =>
      x2 - x1 > 2
        ? `<path d="M${r(x1)} ${CY}H${r(x2)}" fill="none" stroke="currentColor" stroke-width="${dotted ? 3.2 : 2.6}" stroke-linecap="round"${dotted ? ' stroke-dasharray="0.1 6.5"' : ''}/>`
        : '';
    const head = `<path d="M${r(b2 + 1)} ${CY}L${r(b2 - 9)} ${CY - 6.5}L${r(b2 - 7)} ${CY}L${r(b2 - 9)} ${CY + 6.5}Z"/>`;
    parts.push(`<g class="scene-verb">${line(a1, a2)}${verbRing(m.verb, L.ringX)}${line(b1, b2 - 6)}${head}</g>`);
    parts.push(`<g class="scene-obj">${obj.svg}</g>`);
  } else {
    parts.push(`<g class="scene-verb">${verbRing(m.verb, L.ringX)}</g>`);
  }

  const ground = `<path d="M10 ${GY + 1.5}H${SCENE_W - 10}" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.28"/>`;
  const past = m.past ? `<g class="scene-past">${pastMarker(L.ringX)}</g>` : '';
  const size = opts.size !== undefined ? ` width="${opts.size}" height="${r((opts.size * SCENE_H) / SCENE_W)}"` : '';
  const a11y = opts.title ? ` role="img"><title>${escapeXml(english(m))}</title>` : ` aria-hidden="true">`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_W} ${SCENE_H}"${size} fill="currentColor" class="scene"${a11y}` +
    `<defs>${defs}</defs>${ground}${past}${parts.join('')}</svg>`
  );
}

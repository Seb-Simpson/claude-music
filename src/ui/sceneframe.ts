/**
 * Scene framing. The art module draws every scene in one fixed 500 x 140 coordinate system, so
 * "big" means the same size in every tablet. Most scenes use only the middle of that box, which
 * makes figures small on a phone. Here one shared crop is computed per puzzle (the union of every
 * scene it shows), so figures grow as much as the widest scene allows and the scale stays the same
 * across all of the puzzle's tablets.
 */
import {GY, RING, SCENE_H, SCENE_W, SPEED_REACH, sceneLayout} from '../art/scene';
import type {Meaning} from '../core/types';

export type Frame = {x: number; y: number; w: number; h: number};

/** Tops of the verb ring and the past-tense hourglass (CY - RING and CY - RING - 40 in scene.ts). */
const RING_TOP = GY - 36 - RING;
const PAST_TOP = RING_TOP - 40;
const MARGIN_X = 14;
const MARGIN_TOP = 8;
const MIN_W = 220;

/** The tightest box, centred on the verb ring axis, that holds every given scene. */
export const sceneFrame = (meanings: readonly Meaning[]): Frame => {
  const cx = SCENE_W / 2;
  let reach = MIN_W / 2;
  let top: number = GY - 40;
  for (const m of meanings) {
    const L = sceneLayout(m);
    const left = Math.min(L.subj.left - (m.verb === 'chase' ? SPEED_REACH + 4 : 0), L.ringX - RING);
    const right = Math.max(L.obj ? L.obj.right : 0, L.ringX + RING);
    reach = Math.max(reach, cx - left, right - cx);
    top = Math.min(top, L.subj.top, L.obj?.top ?? Infinity, RING_TOP);
    if (m.past) top = Math.min(top, PAST_TOP);
  }
  const x = Math.max(0, Math.floor(cx - reach - MARGIN_X));
  const w = Math.min(SCENE_W, Math.ceil(2 * (cx - x)));
  const y = Math.max(0, Math.floor(top - MARGIN_TOP));
  return {x, y, w, h: Math.min(SCENE_H, GY + 6) - y};
};

/** Re-frame a scene <svg> string to the given box. */
export const framed = (svg: string, f: Frame): string => svg.replace(/viewBox="[^"]*"/, `viewBox="${f.x} ${f.y} ${f.w} ${f.h}"`);

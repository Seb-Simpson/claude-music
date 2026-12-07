/**
 * Glyph rendering. Each stroke is its own path with pathLength=1, so CSS can draw it stroke by
 * stroke by animating stroke-dashoffset from 1 to 0 (see .ink-draw in style.css).
 */
import type {GlyphShape} from '../core/types';

/** Stroke timing for the pen animation, in ms. Exported so sound can be matched to it. */
export const STROKE_MS = 260;
export const STROKE_GAP_MS = 70;
export const drawDuration = (shape: GlyphShape) => shape.strokes.length * (STROKE_MS + STROKE_GAP_MS);

/** The glyph as an <svg> string. `cls` is added to the svg; strokes carry their order as --i. */
export const glyphSvg = (shape: GlyphShape | undefined, cls = 'gl'): string => {
  const strokes = shape?.strokes ?? [];
  const paths = strokes.map((d, i) => `<path d="${d.replace(/"/g, '')}" pathLength="1" style="--i:${i}"/>`).join('');
  return `<svg class="${cls}" viewBox="-6 -6 112 112" aria-hidden="true" focusable="false">${paths}</svg>`;
};

/** Restart the stroke-by-stroke draw on an element that contains glyph svgs. */
export const redraw = (el: Element, delayMs = 0) => {
  for (const svg of el.querySelectorAll<SVGElement>('svg.gl')) {
    svg.classList.remove('ink-draw');
    svg.style.setProperty('--d', `${delayMs}ms`);
    // Force a style flush so the animation restarts.
    void svg.getBoundingClientRect();
    svg.classList.add('ink-draw');
  }
};

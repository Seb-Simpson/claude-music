/**
 * Chip pictograms for the meanings the art module does not draw: the two adjectives and the three
 * grammatical affixes. Solid shapes in the same Isotype manner as src/art: size by scale, plural by
 * repetition, past by the hourglass the scenes use, object by a target.
 */
import type {MorphemeKey} from '../core/types';

const SVG = (body: string) => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="currentColor">${body}</svg>`;

// A reference outline (the "normal" size) drawn faintly, so big and small read as relative scale.
const REF = '<rect x="31" y="31" width="38" height="38" rx="5" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round"/>';

const MARKS: Partial<Record<MorphemeKey, string>> = {
  'a:big': SVG(`<rect x="10" y="10" width="80" height="80" rx="9"/>`),
  'a:small': SVG(`${REF}<rect x="40" y="40" width="20" height="20" rx="3"/>`),
  plural: SVG('<circle cx="20" cy="56" r="13"/><circle cx="50" cy="56" r="13"/><circle cx="80" cy="56" r="13"/>'),
  past: SVG(
    '<rect x="24" y="8" width="52" height="9" rx="3"/><rect x="24" y="83" width="52" height="9" rx="3"/>' +
      '<path d="M31 17h38v9c0 11-11 17-15 24 4 7 15 13 15 24v9H31v-9c0-11 11-17 15-24-4-7-15-13-15-24z" fill="none" stroke="currentColor" stroke-width="5"/>' +
      '<path d="M36 83c0-10 8-14 14-17 6 3 14 7 14 17z"/><path d="M47.5 32h5v28h-5z"/>',
  ),
  obj: SVG('<circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" stroke-width="9"/><circle cx="50" cy="50" r="15"/>'),
};

export const markSvg = (k: MorphemeKey): string | null => MARKS[k] ?? null;

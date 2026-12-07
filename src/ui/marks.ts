/**
 * Pictograms for the meanings the art module does not draw: the two adjectives and the three
 * grammatical affixes. Isotype logic: size by scale, plural by repetition, past by a turned-back
 * arrow, object by a target ring. Same monoline pen as the interface icons.
 */
import type {MorphemeKey} from '../core/types';

const SVG = (body: string) =>
  `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const MARKS: Partial<Record<MorphemeKey, string>> = {
  'a:big': SVG('<rect x="7" y="7" width="34" height="34" rx="3"/><path d="M13 13l-4-4M35 13l4-4M13 35l-4 4M35 35l4 4" stroke-width="2"/>'),
  'a:small': SVG('<rect x="18" y="18" width="12" height="12" rx="2"/><path d="M8 8l6 6M40 8l-6 6M8 40l6-6M40 40l-6-6" stroke-width="2"/>'),
  plural: SVG('<circle cx="11" cy="24" r="5"/><circle cx="24" cy="24" r="5"/><circle cx="37" cy="24" r="5"/>'),
  past: SVG('<path d="M38 30A15 15 0 1 1 33 13"/><path d="M33 5v8h-8"/><path d="M24 16v9l6 4" stroke-width="2.5"/>'),
  obj: SVG('<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="6" fill="currentColor"/>'),
};

export const markSvg = (k: MorphemeKey): string | null => MARKS[k] ?? null;

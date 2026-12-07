/**
 * Engine prose carries inline tokens (see Step in core/types.ts):
 *   [[g:g3]] a glyph, [[s:2]] corpus sentence 2 (0-based), [[m:n:bird]] a morpheme gloss.
 * parseTokens is pure; the DOM rendering lives in text.ts.
 */
import type {GlyphId, MorphemeKey} from '../core/types';

export type Segment =
  | {kind: 'text'; text: string}
  | {kind: 'glyph'; glyph: GlyphId}
  | {kind: 'sentence'; index: number}
  | {kind: 'morpheme'; key: MorphemeKey};

const TOKEN = /\[\[(g|s|m):([^\]]+)\]\]/g;

export const parseTokens = (text: string): Segment[] => {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push({kind: 'text', text: text.slice(last, at)});
    const [, kind, value] = m;
    if (kind === 'g') out.push({kind: 'glyph', glyph: value});
    else if (kind === 'm') out.push({kind: 'morpheme', key: value as MorphemeKey});
    else {
      const n = Number(value);
      // A malformed sentence ref is shown as written rather than dropped.
      out.push(Number.isInteger(n) && n >= 0 ? {kind: 'sentence', index: n} : {kind: 'text', text: m[0]});
    }
    last = at + m[0].length;
  }
  if (last < text.length) out.push({kind: 'text', text: text.slice(last)});
  return out;
};

/** Plain-text rendering, for screen readers and logs: glyphs as "glyph 3", sentences 1-based. */
export const plainText = (text: string, glyphNumber: (g: GlyphId) => number, glossOf: (k: MorphemeKey) => string): string =>
  parseTokens(text)
    .map((s) =>
      s.kind === 'text' ? s.text : s.kind === 'glyph' ? `glyph ${glyphNumber(s.glyph)}` : s.kind === 'sentence' ? `sentence ${s.index + 1}` : glossOf(s.key),
    )
    .join('');

/** Sentence indices referenced in a text, in order of first mention. */
export const sentenceRefs = (text: string): number[] => [
  ...new Set(parseTokens(text).flatMap((s) => (s.kind === 'sentence' ? [s.index] : []))),
];

/**
 * Renders engine prose (reasons, hints, Watch Claude captions) with its inline tokens:
 * glyphs drawn inline, sentence refs as buttons that jump to the tablet, glosses in italics.
 */
import type {GlyphId, Puzzle} from '../core/types';
import {h, fromHTML} from './dom';
import {glyphSvg} from './glyph';
import {displayGloss, spokenGloss} from './state';
import {parseTokens} from './tokens';

export type TextCtx = {
  puzzle: Puzzle;
  /** Number shown for a glyph (1-based glossary position). */
  glyphNumber: (g: GlyphId) => number;
  /** Is the glyph known, for colouring inline glyphs. */
  known: (g: GlyphId) => boolean;
  onSentence?: (i: number) => void;
};

export const renderProse = (text: string, ctx: TextCtx): DocumentFragment => {
  const frag = document.createDocumentFragment();
  for (const s of parseTokens(text)) {
    if (s.kind === 'text') frag.append(s.text);
    else if (s.kind === 'glyph') {
      const el = h('span.inline-glyph', {role: 'img', 'aria-label': `glyph ${ctx.glyphNumber(s.glyph)}`, 'data-g': s.glyph});
      if (ctx.known(s.glyph)) el.classList.add('known');
      el.append(fromHTML(glyphSvg(ctx.puzzle.lang.script[s.glyph], 'gl', ctx.puzzle.lang.scriptStyle)));
      frag.append(el);
    } else if (s.kind === 'sentence') {
      const label = `sentence ${s.index + 1}`;
      frag.append(
        ctx.onSentence
          ? h('button.sref', {type: 'button', onclick: () => ctx.onSentence!(s.index)}, label)
          : h('span.sref', {}, label),
      );
    } else {
      const g = displayGloss(s.key);
      frag.append(h(g.grammatical ? 'span.gloss.gram' : 'em.gloss', {title: spokenGloss(s.key)}, g.grammatical ? spokenGloss(s.key) : g.text));
    }
  }
  return frag;
};

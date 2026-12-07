/**
 * Assembly: grammar + phonology + lexicon + names + script into one `Language`.
 *
 * Kept separate from index.ts so it can be tested with any script generator: index.ts wires in
 * the real one (script.ts).
 */
import type {GlyphShape, Language, MorphemeKey} from '../core/types';
import {generateGrammar, type GrammarConstraints} from './grammar';
import {makeAffixes, makeRoots} from './lexicon';
import {makeNames} from './names';
import {generatePhonology} from './phonology';
import {AFFIX_KEYS, ALL_KEYS, ROOT_KEYS, STAGE, streamFor} from './util';

export type ScriptGenerator = (seed: number, counts: {roots: number; affixes: number}) => {roots: GlyphShape[]; affixes: GlyphShape[]};

/**
 * Accent hues (degrees) for ink that reads well on cool off-white paper and on dark slate: reds,
 * vermilions, oranges, jades, teals, ceruleans, violets, magentas and crimsons. Skipped on purpose:
 * 40-140 (yellows and olives go muddy or illegible on paper) and 215-245 (too close to the
 * blue-black body ink to read as an accent).
 */
export const INK_HUES: readonly number[] = [4, 14, 26, 150, 164, 178, 192, 204, 252, 266, 280, 294, 308, 324, 340, 352];

export function buildLanguage(seed: number, constraints: GrammarConstraints | undefined, script: ScriptGenerator): Language {
  const grammar = generateGrammar(streamFor(seed, STAGE.grammar), constraints);
  const phonology = generatePhonology(streamFor(seed, STAGE.phonology));
  const roots = makeRoots(streamFor(seed, STAGE.roots), phonology);
  const affixes = makeAffixes(streamFor(seed, STAGE.affixes), phonology, grammar, roots);
  const {name, endonym} = makeNames(streamFor(seed, STAGE.names), phonology, grammar, Object.values(roots));
  const sound = {...roots, ...affixes} as Record<MorphemeKey, string>;

  // Glyph ids are shuffled independently of morpheme order, so "g0" says nothing about meaning.
  const ids = streamFor(seed, STAGE.glyphIds).shuffle(ALL_KEYS.map((_, i) => `g${i}`));
  const drawn = script(seed, {roots: ROOT_KEYS.length, affixes: AFFIX_KEYS.length});
  // The script builds glyphs one after another (later ones must differ from more predecessors),
  // so shuffle which morpheme gets which shape: no part of speech gets systematically later glyphs.
  const shapeRng = streamFor(seed, STAGE.glyphShapes);
  const shapes = {roots: shapeRng.shuffle([...drawn.roots]), affixes: shapeRng.shuffle([...drawn.affixes])};
  const glyphOf = {} as Record<MorphemeKey, string>;
  const morphemeOf: Record<string, MorphemeKey> = {};
  const glyphs: Record<string, GlyphShape> = {};
  ALL_KEYS.forEach((k, i) => {
    glyphOf[k] = ids[i];
    morphemeOf[ids[i]] = k;
    glyphs[ids[i]] = i < ROOT_KEYS.length ? shapes.roots[i] : shapes.affixes[i - ROOT_KEYS.length];
  });

  const hueRng = streamFor(seed, STAGE.hue);
  const hue = (hueRng.pick(INK_HUES) + hueRng.int(-4, 4) + 360) % 360;
  return {seed, name, endonym, grammar, glyphOf, morphemeOf, sound, script: glyphs, hue};
}

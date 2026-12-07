/**
 * The UI's only door to the art and audio modules.
 */
import {pictogramSvg} from '../art/pictograms';
import type {MorphemeKey, Noun, Verb} from '../core/types';
import {markSvg} from './marks';

export {sceneSvg} from '../art/scene';
export {createSound} from '../audio/sound';
export type {Sound} from '../audio/sound';

/** A pictogram for any morpheme: nouns and verbs from the art module, the rest from ./marks. */
export const morphemeSvg = (k: MorphemeKey): string => markSvg(k) ?? pictogramSvg(k.split(':')[1] as Noun | Verb);

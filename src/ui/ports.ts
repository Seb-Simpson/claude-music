/**
 * The UI's only door to the art and audio modules. Swap the sources here at integration.
 */
import type {MorphemeKey} from '../core/types';
import {markSvg} from './marks';
import {morphemeSvg as standinPictogram} from './standins';

export {sceneSvg, createSound} from './standins';
export type {Sound} from './standins';

/** A pictogram for any morpheme: nouns and verbs from the art module, the rest from ./marks. */
export const morphemeSvg = (k: MorphemeKey): string => markSvg(k) ?? standinPictogram(k);

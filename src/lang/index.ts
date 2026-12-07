/**
 * Glossa's language generator. `generateLanguage(seed, constraints?)` invents a complete language:
 * grammar (grammar.ts), sounds (phonology.ts, lexicon.ts), names (names.ts) and script (script.ts).
 * Deterministic per seed.
 */
import type {LanguageFactory} from '../core/engine';
import {buildLanguage} from './assemble';
import {generateScript} from './script';

export const generateLanguage: LanguageFactory = (seed, constraints) => buildLanguage(seed, constraints, generateScript);

export {describeGrammar} from './grammar';
export {syllabify} from './phonology';

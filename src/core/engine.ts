import type {Fact, GlyphId, MorphemeKey, Order, Puzzle, Step, Word} from './types';
import type {Language} from './types';

/** Builds a language from a seed. Constraints let early tiers force simple grammar. */
export type LanguageFactory = (seed: number, constraints?: {order?: Order; obj?: boolean}) => Language;

export type Verdict = {ok: true} | {ok: false; reason: string};

/**
 * Everything the presentation layer needs from the game logic. `reason` and Step.text use the
 * inline tokens documented on Step ([[g:..]], [[s:..]], [[m:..]]).
 */
export interface Engine {
  daily(date: Date): Puzzle;
  practice(tier: 1 | 2 | 3 | 4 | 5, seed: number): Puzzle;
  /** Hand-tuned first-contact puzzles that teach the mechanics in order (1..3). */
  tutorial(n: 1 | 2 | 3): Puzzle;
  /** Full human-style deduction, in order, from nothing known to everything the tasks need. */
  solveSteps(p: Puzzle): Step[];
  /** The easiest next deduction given what the player has confirmed, or null if nothing is left. */
  /** `noted`: grammar facts the player has already been shown by earlier hints, so they are not repeated. */
  nextHint(p: Puzzle, confirmed: Partial<Record<GlyphId, MorphemeKey>>, noted?: Fact[]): Step | null;
  /** Is this glyph this morpheme? If not, an honest, specific reason grounded in the corpus. */
  checkGuess(p: Puzzle, glyph: GlyphId, morpheme: MorphemeKey): Verdict;
  /** Check a task answer: glyph words for 'write', a choice index for 'read'. */
  checkTask(p: Puzzle, taskIndex: number, answer: Word[] | number): Verdict;
}

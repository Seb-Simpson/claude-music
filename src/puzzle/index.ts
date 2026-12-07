/**
 * The puzzle engine: daily, practice and tutorial puzzles, the reasoning trace, hints, and
 * evidence-based checking of guesses and task answers.
 */
import type {Engine, LanguageFactory, Verdict} from '../core/engine';
import {hashString} from '../core/rng';
import type {Puzzle, Step} from '../core/types';
import {checkRead, checkWrite} from './check';
import {makePuzzle, type Tier} from './generate';
import {explainWrongGuess, nextHint, solveSteps} from './deduce';
import {tutorialPuzzle} from './tutorials';

export {makePuzzle} from './generate';
export type {Tier} from './generate';

/** Difficulty through the week (GDD): Monday tier 2, rising to tier 5 at the weekend. */
export const WEEKDAY_TIER: Record<number, Tier> = {0: 5, 1: 2, 2: 3, 3: 3, 4: 4, 5: 4, 6: 5};

/** The local calendar date, "YYYY-MM-DD": everyone in a time zone shares a day's puzzle. */
export const localDateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const createEngine = (makeLanguage: LanguageFactory): Engine => {
  // Puzzles are immutable once made; cache the (pure) reasoning trace per puzzle object.
  const traces = new WeakMap<Puzzle, Step[]>();
  const trace = (p: Puzzle) => {
    let t = traces.get(p);
    if (!t) traces.set(p, (t = solveSteps(p).steps));
    return t;
  };
  return {
    daily(date) {
      const key = localDateKey(date);
      return makePuzzle({id: `daily-${key}`, seed: hashString(`glossa-daily-${key}`), tier: WEEKDAY_TIER[date.getDay()], makeLanguage});
    },
    practice(tier, seed) {
      return makePuzzle({id: `practice-${tier}-${seed}`, seed, tier, makeLanguage});
    },
    tutorial(n) {
      return tutorialPuzzle(n, makeLanguage);
    },
    solveSteps: (p) => trace(p),
    nextHint: (p, confirmed, noted) => nextHint(p, confirmed, noted),
    checkGuess(p, glyph, morpheme): Verdict {
      return p.lang.morphemeOf[glyph] === morpheme ? {ok: true} : {ok: false, reason: explainWrongGuess(p, glyph, morpheme)};
    },
    checkTask(p, i, answer): Verdict {
      const t = p.tasks[i];
      if (!t) return {ok: false, reason: 'There is no such task.'};
      if (t.kind === 'write') return Array.isArray(answer) ? checkWrite(p, t.meaning, answer, trace(p)) : {ok: false, reason: 'Write the sentence with glyphs.'};
      return typeof answer === 'number' ? checkRead(p, t.choices, t.answer, answer, trace(p)) : {ok: false, reason: 'Pick one of the scenes.'};
    },
  };
};

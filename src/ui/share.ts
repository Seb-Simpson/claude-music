/**
 * Results: the spoiler-free share string, time formatting and daily stats. Pure functions.
 */
import type {Puzzle} from '../core/types';
import type {Progress} from './state';

export const formatTime = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** YYYY-MM-DD in local time: the key for "today's" puzzle and the streak. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Mon 7 Dec", fixed English so share strings read the same everywhere. */
export const shortDate = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

/** One mark per glyph in glossary order: reasoned, hinted, shown by Claude, never assigned. */
export const MARKS = {reason: '●', hint: '◐', claude: '○', none: '·'} as const;

export const glyphRow = (p: Puzzle, pr: Progress): string => p.glossary.map((g) => MARKS[pr.how[g] ?? 'none']).join('');

/**
 * The share text. It names the day, the language and the effort, never a meaning or a glyph shape.
 * e.g.
 *   Glossa, Mon 7 Dec
 *   Vethic, tier 4, Steady
 *   ●●●◐●●●●·●●●
 *   4:12, 2 hints, 1 blot
 */
export const shareText = (p: Puzzle, pr: Progress, kind: 'daily' | 'practice' | 'tutorial', date: Date): string => {
  const head = kind === 'daily' ? `Glossa, ${shortDate(date)}` : kind === 'practice' ? 'Glossa practice' : 'Glossa, first contact';
  const effort = [formatTime(pr.elapsedMs), plural(pr.hints, 'hint'), plural(pr.blots, 'blot')];
  if (pr.assisted) effort.push('with Claude');
  return [head, `${p.lang.name}, tier ${p.tier}, ${p.difficulty.label}`, glyphRow(p, pr), effort.join(', ')].join('\n');
};

export type Stats = {v: 1; solved: number; streak: number; best: number; lastDaily: string | null};
export const newStats = (): Stats => ({v: 1, solved: 0, streak: 0, best: 0, lastDaily: null});

/** The day before a YYYY-MM-DD key (calendar arithmetic in UTC so DST cannot skip a day). */
export const previousDay = (key: string): string => {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d - 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};

/** Count a solved daily once; the streak continues only from yesterday's daily. */
export const recordDaily = (s: Stats, key: string): Stats => {
  if (s.lastDaily === key) return s;
  const streak = s.lastDaily === previousDay(key) ? s.streak + 1 : 1;
  return {...s, solved: s.solved + 1, streak, best: Math.max(s.best, streak), lastDaily: key};
};

/** The streak as it stands today: broken if the last solved daily is older than yesterday. */
export const currentStreak = (s: Stats, today: string) => (s.lastDaily === today || s.lastDaily === previousDay(today) ? s.streak : 0);

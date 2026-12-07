/**
 * The app shell: one base screen at a time (title, practice, puzzle) plus the modal stack.
 * Owns the shared context: engine, sound, settings and stats.
 */
import type {Engine} from '../core/engine';
import type {Puzzle} from '../core/types';
import {closeTopModal, modalOpen} from './modal';
import {createSound, type Sound} from './ports';
import {loadSettings, saveSettings, type Settings, watchSettings} from './settings';
import {newStats, type Stats} from './share';
import {load, save} from './storage';
import {mountTitle} from './screens/title';
import {mountPractice} from './screens/practice';
import {mountPuzzle} from './screens/puzzle';

export type Mode = {kind: 'daily'; date: Date} | {kind: 'practice'; tier: 1 | 2 | 3 | 4 | 5; seed: number} | {kind: 'tutorial'; n: 1 | 2 | 3};
export type Route = {name: 'title'} | {name: 'practice'} | {name: 'puzzle'; mode: Mode};

/** A mounted screen. `key` handles keys the modal layer did not take. */
export type Screen = {el: HTMLElement; destroy?: () => void; key?: (e: KeyboardEvent) => boolean; focus?: () => void};

export type Ctx = {
  engine: Engine;
  sound: Sound;
  settings: () => Settings;
  setSettings: (s: Partial<Settings>) => void;
  stats: () => Stats;
  setStats: (s: Stats) => void;
  go: (r: Route) => void;
  /** Today's date; overridable for tests via ?date=YYYY-MM-DD. */
  today: () => Date;
  /** The puzzle for a mode, generated once and cached (generation takes tens of ms). */
  puzzle: (mode: Mode) => Puzzle;
  /** The puzzle most recently requested (the one on screen), for the test hook. */
  last?: Puzzle;
};

const modeKey = (m: Mode) => (m.kind === 'daily' ? `d:${m.date.toDateString()}` : m.kind === 'practice' ? `p:${m.tier}:${m.seed}` : `t:${m.n}`);

export const startApp = (root: HTMLElement, engine: Engine) => {
  let settings = loadSettings();
  let stats: Stats = load<Stats>('stats') ?? newStats();
  const sound = createSound();
  sound.setEnabled(false);
  const applySettings = watchSettings(() => settings);

  const forcedDate = new URLSearchParams(location.search).get('date');
  const today = () => (forcedDate && /^\d{4}-\d\d-\d\d$/.test(forcedDate) ? new Date(forcedDate + 'T12:00:00') : new Date());

  let screen: Screen | null = null;
  const cache = new Map<string, Puzzle>();
  const ctx: Ctx = {
    puzzle: (m) => {
      const k = modeKey(m);
      let p = cache.get(k);
      if (!p) {
        p = m.kind === 'daily' ? engine.daily(m.date) : m.kind === 'practice' ? engine.practice(m.tier, m.seed) : engine.tutorial(m.n);
        if (cache.size > 8) cache.clear();
        cache.set(k, p);
      }
      ctx.last = p;
      return p;
    },
    engine,
    sound,
    settings: () => settings,
    setSettings: (s) => {
      settings = {...settings, ...s};
      saveSettings(settings);
      applySettings();
      if (unlocked) {
        sound.setEnabled(settings.sound);
        sound.setAmbience(settings.sound && settings.ambience);
      }
    },
    stats: () => stats,
    setStats: (s) => {
      stats = s;
      save('stats', s);
    },
    go: (r) => {
      screen?.destroy?.();
      root.replaceChildren();
      screen = r.name === 'title' ? mountTitle(ctx) : r.name === 'practice' ? mountPractice(ctx) : mountPuzzle(ctx, r.mode);
      root.append(screen.el);
      window.scrollTo(0, 0);
      screen.focus?.();
    },
    today,
  };

  // Audio only after a user gesture: the first tap or key unlocks it, with the player's setting.
  let unlocked = false;
  // unlock() is cheap and idempotent, so every gesture calls it (iOS may suspend the context).
  const unlock = () => {
    void Promise.resolve(sound.unlock())
      .then(() => {
        if (unlocked) return;
        unlocked = true;
        sound.setEnabled(settings.sound);
        sound.setAmbience(settings.sound && settings.ambience);
      })
      .catch(() => {});
  };
  document.addEventListener('pointerdown', unlock, {capture: true});
  document.addEventListener('keydown', unlock, {capture: true});

  // Keyboard: the modal layer first, then the screen. Mark keyboard use so focus rings and key
  // badges show only for keyboard players.
  document.addEventListener('keydown', (e) => {
    document.documentElement.dataset.input = 'keys';
    if (e.key === 'Escape' && closeTopModal()) {
      e.preventDefault();
      return;
    }
    if (modalOpen()) return;
    if (screen?.key?.(e)) e.preventDefault();
  });
  document.addEventListener('pointerdown', () => (document.documentElement.dataset.input = 'pointer'), {capture: true});

  ctx.go({name: 'title'});
  return ctx;
};

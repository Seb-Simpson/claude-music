/**
 * Player settings: sound, motion and theme. Resolution rules are pure; apply() writes them to the
 * document root as data-ink (light|dark) and data-motion (full|reduce), which the CSS keys off.
 */
import {load, save} from './storage';

export type Tri<T extends string> = 'auto' | T;
export type Settings = {v: 1; sound: boolean; ambience: boolean; motion: Tri<'reduce' | 'full'>; theme: Tri<'light' | 'dark'>};

export const DEFAULT_SETTINGS: Settings = {v: 1, sound: true, ambience: false, motion: 'auto', theme: 'auto'};

export const loadSettings = (): Settings => {
  const s = load<Partial<Settings>>('settings');
  const ok = <T>(v: unknown, xs: readonly T[], d: T) => (xs.includes(v as T) ? (v as T) : d);
  return {
    v: 1,
    sound: typeof s?.sound === 'boolean' ? s.sound : DEFAULT_SETTINGS.sound,
    ambience: s?.ambience === true,
    motion: ok(s?.motion, ['auto', 'reduce', 'full'] as const, 'auto'),
    theme: ok(s?.theme, ['auto', 'light', 'dark'] as const, 'auto'),
  };
};
export const saveSettings = (s: Settings) => save('settings', s);

/** Theme: an explicit choice wins, then the host page's data-theme, then the OS preference. */
export const resolveTheme = (setting: Settings['theme'], host: string | undefined, prefersDark: boolean): 'light' | 'dark' =>
  setting !== 'auto' ? setting : host === 'dark' || host === 'light' ? host : prefersDark ? 'dark' : 'light';

export const resolveMotion = (setting: Settings['motion'], prefersReduce: boolean): 'full' | 'reduce' =>
  setting !== 'auto' ? setting : prefersReduce ? 'reduce' : 'full';

const mq = (q: string) => (typeof matchMedia === 'function' ? matchMedia(q) : null);

/** Apply settings to the root, and keep "auto" in step with OS and host changes. */
export const watchSettings = (get: () => Settings, onChange?: () => void) => {
  const root = document.documentElement;
  const dark = mq('(prefers-color-scheme: dark)');
  const reduce = mq('(prefers-reduced-motion: reduce)');
  const apply = () => {
    const s = get();
    root.dataset.ink = resolveTheme(s.theme, root.dataset.theme, !!dark?.matches);
    root.dataset.motion = resolveMotion(s.motion, !!reduce?.matches);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', root.dataset.ink === 'dark' ? '#10151c' : '#edf0ee');
    onChange?.();
  };
  dark?.addEventListener('change', apply);
  reduce?.addEventListener('change', apply);
  // The host frame may set data-theme on our root; follow it while the setting is "auto".
  new MutationObserver(apply).observe(root, {attributes: true, attributeFilter: ['data-theme']});
  apply();
  return apply;
};

export const reducedMotion = () => document.documentElement.dataset.motion === 'reduce';

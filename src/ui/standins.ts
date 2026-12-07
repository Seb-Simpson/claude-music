/**
 * Stand-ins for the art (src/art) and audio (src/audio) modules, used until the workers deliver.
 * The rest of the UI imports these only through ./ports, so switching is a one-file change.
 */
import {english, gloss} from '../core/realize';
import type {Meaning, MorphemeKey} from '../core/types';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);

/** Placeholder scene: a framed English caption (the real one is an Isotype pictogram scene). */
export const sceneSvg = (m: Meaning, opts: {size?: number; title?: boolean} = {}): string => {
  const t = esc(english(m));
  return `<svg viewBox="0 0 320 96" width="${opts.size ?? 320}" role="img" aria-label="${t}" xmlns="http://www.w3.org/2000/svg">${opts.title ? `<title>${t}</title>` : ''}<rect x="1" y="1" width="318" height="94" rx="6" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="4 4"/><text x="160" y="54" text-anchor="middle" font-size="16" fill="currentColor" font-style="italic">${t}</text></svg>`;
};

/** Placeholder pictogram for one morpheme. */
export const morphemeSvg = (k: MorphemeKey): string => {
  const label = esc(gloss(k).replace(/[()]/g, '').slice(0, 2));
  return `<svg viewBox="0 0 48 48" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" stroke-width="2.5"/><text x="24" y="30" text-anchor="middle" font-size="16" fill="currentColor">${label}</text></svg>`;
};

export interface Sound {
  unlock(): void | Promise<void>;
  setEnabled(on: boolean): void;
  readonly enabled: boolean;
  setLanguageKey(seed: number): void;
  stroke(ms: number): void;
  select(): void;
  place(): void;
  decipher(n: number): void;
  refuse(): void;
  hint(): void;
  solve(): void;
  speak(syllables: string[], gapMs?: number): Promise<void>;
  setAmbience(on: boolean): void;
}

/** Silent Sound with the real interface; speak() resolves after roughly the time it would take. */
export const createSound = (): Sound => {
  let on = false;
  return {
    unlock() {},
    setEnabled(v) {
      on = v;
    },
    get enabled() {
      return on;
    },
    setLanguageKey() {},
    stroke() {},
    select() {},
    place() {},
    decipher() {},
    refuse() {},
    hint() {},
    solve() {},
    speak: (syl, gap = 120) => new Promise((r) => setTimeout(r, syl.length * (220 + gap))),
    setAmbience() {},
  };
};

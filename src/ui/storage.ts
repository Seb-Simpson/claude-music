/**
 * localStorage, wrapped: in a sandboxed, cross-site frame it may be missing, full or throw on
 * access. Every call degrades to "nothing stored" and the game plays on.
 */
const PREFIX = 'glossa:';

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const load = <T>(key: string): T | null => {
  try {
    const raw = store()?.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

export const save = (key: string, value: unknown): void => {
  try {
    store()?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: keep playing */
  }
};

export const remove = (key: string): void => {
  try {
    store()?.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
};

/** Keys under our prefix, for pruning old puzzles. */
export const keys = (): string[] => {
  try {
    const s = store();
    if (!s) return [];
    const out: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
    }
    return out;
  } catch {
    return [];
  }
};

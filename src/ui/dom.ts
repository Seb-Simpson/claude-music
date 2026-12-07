/** Small DOM helpers: element building, icons, the live region and focus trapping. */

type Attrs = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;
type Child = Node | string | null | undefined | false;

/** h('button.chip', {onclick, 'aria-label': 'x'}, 'text') */
export const h = <K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] => {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag as K);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v as EventListener);
    else if (k === 'html') el.innerHTML = String(v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
};

/** An element from trusted, app-generated markup (our own SVG strings). */
export const fromHTML = (html: string): Element => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild!;
};

/** Monoline interface icons, drawn in the same pen as the script. 24-unit box. */
const ICONS: Record<string, string> = {
  back: 'M15 5 8 12l7 7',
  close: 'M6 6l12 12M18 6 6 18',
  hint: 'M9.5 18h5M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  play: 'M8 5.5v13l10-6.5z',
  pause: 'M9 5.5v13M15 5.5v13',
  next: 'M7 5.5v13l8-6.5zM18 5.5v13',
  prev: 'M17 5.5v13l-8-6.5zM6 5.5v13',
  space: 'M4 10v4h16v-4',
  backspace: 'M9 6h11v12H9l-5-6zM12 9.5l5 5M17 9.5l-5 5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  sound: 'M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
};
export const icon = (name: keyof typeof ICONS | string, cls = 'icon') =>
  fromHTML(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ICONS[name] ?? ''}"/></svg>`);

let live: HTMLElement | null = null;
/** Speak to screen readers through one polite live region. */
export const announce = (text: string) => {
  if (!live) {
    live = h('div.sr-only', {'aria-live': 'polite', 'aria-atomic': 'true'});
    document.body.append(live);
  }
  live.textContent = '';
  // A new text node in a fresh task, so repeated messages are re-announced.
  setTimeout(() => (live!.textContent = text), 30);
};

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
export const focusables = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.offsetParent !== null || e === document.activeElement);

/** Keep Tab inside a modal. Returns the remover. */
export const trapFocus = (root: HTMLElement) => {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const f = focusables(root);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  };
  root.addEventListener('keydown', onKey);
  return () => root.removeEventListener('keydown', onKey);
};

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

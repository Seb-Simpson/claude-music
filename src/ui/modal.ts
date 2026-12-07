/**
 * Modal stack. Only the top modal takes input; focus moves in on open and returns on close.
 * Esc and the scrim close the top modal.
 */
import {focusables, h, trapFocus} from './dom';
import {reducedMotion} from './settings';

type Entry = {el: HTMLElement; close: () => void};
const stack: Entry[] = [];

export const modalOpen = () => stack.length > 0;

export const openModal = (
  content: HTMLElement,
  opts: {label: string; kind?: 'sheet' | 'card'; onClose?: () => void; focus?: HTMLElement | null; dismissable?: boolean},
): (() => void) => {
  const back = document.activeElement as HTMLElement | null;
  const dialog = h(`div.modal.${opts.kind ?? 'sheet'}`, {role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.label, tabindex: -1});
  const scrim = h('div.scrim');
  const wrap = h('div.modal-wrap', {}, scrim, dialog);
  dialog.append(content);
  document.body.append(wrap);
  const untrap = trapFocus(dialog);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    untrap();
    const i = stack.findIndex((e) => e.el === wrap);
    if (i >= 0) stack.splice(i, 1);
    const done = () => wrap.remove();
    if (reducedMotion()) done();
    else {
      wrap.classList.add('leaving');
      setTimeout(done, 200);
    }
    opts.onClose?.();
    // Return focus to where it was; if that control was rebuilt meanwhile, to the open panel tab.
    const target = back && document.contains(back) && back !== document.body ? back : document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    target?.focus({preventScroll: true});
  };
  if (opts.dismissable !== false) scrim.addEventListener('click', close);
  stack.push({el: wrap, close});
  requestAnimationFrame(() => (opts.focus ?? focusables(dialog)[0] ?? dialog).focus({preventScroll: true}));
  return close;
};

/** Esc closes the top modal; returns true if it handled the key. */
export const closeTopModal = (): boolean => {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.close();
  return true;
};

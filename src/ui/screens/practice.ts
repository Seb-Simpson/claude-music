/** Practice: pick a tier; each tier adds one grammatical idea to the one before. */
import type {Ctx, Screen} from '../app';
import {h, icon} from '../dom';

export const TIER_INFO: Record<1 | 2 | 3 | 4 | 5, {name: string; adds: string}> = {
  1: {name: 'Roots', adds: 'Subject, verb, object, in that order.'},
  2: {name: 'Word order', adds: 'The verb may come first, last or between.'},
  3: {name: 'Plurals', adds: 'A glyph that turns one thing into many.'},
  4: {name: 'Adjectives', adds: 'Big and small, before or after the noun.'},
  5: {name: 'Tense and case', adds: 'Past-tense verbs and marked objects.'},
};

export const mountPractice = (ctx: Ctx): Screen => {
  const list = h('ol.tiers', {});
  const buttons: HTMLButtonElement[] = [];
  for (const t of [1, 2, 3, 4, 5] as const) {
    const b = h(
      'button.tier',
      {type: 'button', onclick: () => ctx.go({name: 'puzzle', mode: {kind: 'practice', tier: t, seed: (Math.random() * 2 ** 31) >>> 0}})},
      h('span.tier-n', {'aria-hidden': 'true'}, String(t)),
      h('span.tier-text', {}, h('span.tier-name', {}, h('span.sr-only', {}, `Tier ${t}: `), TIER_INFO[t].name), h('span.tier-adds', {}, TIER_INFO[t].adds)),
    );
    buttons.push(b);
    list.append(h('li', {}, b));
  }
  const el = h(
    'section.screen.practice',
    {'aria-labelledby': 'practice-h'},
    h('header.bar', {}, h('button.icon-btn', {type: 'button', 'aria-label': 'Back to title', onclick: () => ctx.go({name: 'title'})}, icon('back')), h('h1', {id: 'practice-h'}, 'Practice')),
    h('p.lede', {}, 'A fresh language each time. Each tier adds one idea to the last.'),
    list,
  );
  return {
    el,
    focus: () => buttons[0].focus({preventScroll: true}),
    key: (e) => {
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape') return ctx.go({name: 'title'}), true;
      if (i < 0) return false;
      if (e.key === 'ArrowDown') return buttons[Math.min(4, i + 1)].focus(), true;
      if (e.key === 'ArrowUp') return buttons[Math.max(0, i - 1)].focus(), true;
      if (/^[1-5]$/.test(e.key)) return buttons[Number(e.key) - 1].click(), true;
      return false;
    },
  };
};

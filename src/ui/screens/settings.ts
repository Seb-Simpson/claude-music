/** The small settings sheet: sound, motion, theme. Changes apply immediately. */
import {h, icon} from '../dom';
import {openModal} from '../modal';
import type {Ctx} from '../app';
import type {Settings} from '../settings';

const segmented = <T extends string>(name: string, label: string, value: T, options: [T, string][], onPick: (v: T) => void) => {
  const group = h('div.seg', {role: 'radiogroup', 'aria-label': label});
  for (const [v, text] of options) {
    const id = `${name}-${v}`;
    const input = h('input', {type: 'radio', name, id, value: v, checked: v === value, onchange: () => onPick(v)});
    group.append(h('span.seg-opt', {}, input, h('label', {for: id}, text)));
  }
  return h('div.setting', {}, h('span.setting-label', {}, label), group);
};

export const openSettings = (ctx: Ctx) => {
  const s = ctx.settings();
  const soundBox = h('input', {
    type: 'checkbox',
    role: 'switch',
    id: 'set-sound',
    checked: s.sound,
    onchange: (e: Event) => {
      const on = (e.target as HTMLInputElement).checked;
      ctx.setSettings({sound: on});
      if (on) ctx.sound.place();
    },
  });
  const roomBox = h('input', {
    type: 'checkbox',
    role: 'switch',
    id: 'set-room',
    checked: s.ambience,
    onchange: (e: Event) => ctx.setSettings({ambience: (e.target as HTMLInputElement).checked}),
  });
  let close = () => {};
  const body = h(
    'div.settings',
    {},
    h('div.sheet-head', {}, h('h2', {}, 'Settings'), h('button.icon-btn', {type: 'button', 'aria-label': 'Close settings', onclick: () => close()}, icon('close'))),
    h('div.setting', {}, h('label.setting-label', {for: 'set-sound'}, 'Sound'), h('span.switch', {}, soundBox, h('span.switch-track', {'aria-hidden': 'true'}))),
    h('div.setting', {}, h('label.setting-label', {for: 'set-room'}, 'Room tone', h('span.setting-sub', {}, 'A quiet drone in the language\u2019s key')), h('span.switch', {}, roomBox, h('span.switch-track', {'aria-hidden': 'true'}))),
    segmented<Settings['motion']>('motion', 'Motion', s.motion, [['auto', 'Auto'], ['reduce', 'Reduced'], ['full', 'Full']], (v) => ctx.setSettings({motion: v})),
    segmented<Settings['theme']>('theme', 'Dark mode', s.theme, [['auto', 'Auto'], ['dark', 'On'], ['light', 'Off']], (v) => ctx.setSettings({theme: v})),
    matchMedia('(pointer: coarse)').matches ? h('p.fine', {}, 'No sound? Check the silent switch.') : null,
  );
  close = openModal(body, {label: 'Settings', kind: 'sheet'});
};

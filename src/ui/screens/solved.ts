/**
 * The solved card: the sentence the player wrote (or read), drawn again in the script with its
 * reading and translation, the effort (time, hints, blots) and a spoiler-free share string.
 */
import {english} from '../../core/realize';
import type {Puzzle} from '../../core/types';
import type {Ctx, Mode} from '../app';
import {announce, fromHTML, h, icon} from '../dom';
import {drawDuration, glyphSvg, redraw} from '../glyph';
import {openModal} from '../modal';
import {reducedMotion} from '../settings';
import {formatTime, glyphRow, shareText} from '../share';
import {answerWords, displayGloss, type Progress, romaniseWord} from '../state';

export const openSolved = (ctx: Ctx, o: {puzzle: Puzzle; progress: Progress; mode: Mode; onWatch: () => void}) => {
  const {puzzle: p, progress: pr, mode} = o;
  const ti = p.tasks.length - 1;
  const task = p.tasks[ti];
  const words = answerWords(p, ti);
  const meaning = task.kind === 'write' ? task.meaning : task.choices[task.answer];

  // The sentence, interlinear: glyphs, reading, gloss per morpheme.
  const sentence = h('div.card-sentence', {'aria-hidden': 'true'});
  let delay = 250;
  for (const w of words) {
    const word = h('span.word');
    for (const g of w.glyphs) {
      const k = p.lang.morphemeOf[g];
      const d = displayGloss(k);
      const cell = h('span.gx.known', {}, fromHTML(glyphSvg(p.lang.script[g], 'gl', p.lang.scriptStyle)), h('span.ro', {}, p.lang.sound[k] ?? ''), h('span', {class: `ig${d.grammatical ? ' gram' : ''}`}, d.text));
      cell.dataset.delay = String(delay);
      delay += Math.min(420, drawDuration(p.lang.script[g]) * 0.6);
      word.append(cell);
    }
    sentence.append(word);
  }

  const text = shareText(p, pr, mode.kind, mode.kind === 'daily' ? mode.date : ctx.today());
  const copied = h('p.copied', {role: 'status'});
  const fallback = h('textarea.share-fallback', {readonly: true, rows: 4, 'aria-label': 'Result to copy', hidden: true});
  const copy = h(
    'button.btn.primary',
    {
      type: 'button',
      onclick: async () => {
        try {
          if (!navigator.clipboard) throw new Error('no clipboard');
          await navigator.clipboard.writeText(text);
          copied.textContent = 'Copied. Paste it anywhere.';
          ctx.sound.place();
        } catch {
          // Clipboard refused (sandboxed frame, old browser): show the text, selected, to copy by hand.
          fallback.value = text;
          fallback.hidden = false;
          fallback.focus();
          fallback.select();
          copied.textContent = 'Select the text and copy it.';
        }
      },
    },
    icon('copy'),
    h('span', {}, 'Copy result'),
  );

  let close = () => {};
  const next =
    mode.kind === 'tutorial' && mode.n < 3
      ? h('button.btn', {type: 'button', onclick: () => (close(), ctx.go({name: 'puzzle', mode: {kind: 'tutorial', n: (mode.n + 1) as 2 | 3}}))}, `Next lesson`)
      : h('button.btn', {type: 'button', onclick: () => (close(), ctx.go({name: 'practice'}))}, mode.kind === 'practice' ? 'Another one' : 'Practice');

  const stat = (label: string, value: string) => h('div.stat', {}, h('dt', {}, label), h('dd', {}, value));
  const body = h(
    'div.card-body',
    {},
    h('div.sheet-head', {}, h('h2', {}, pr.assisted ? `${p.lang.name}, read with Claude` : `${p.lang.name}, deciphered`), h('button.icon-btn', {type: 'button', 'aria-label': 'Close', onclick: () => close()}, icon('close'))),
    sentence,
    h('p.card-reading', {}, h('span.pron', {}, words.map((w) => romaniseWord(p, w)).join(' '))),
    h('p.card-english', {}, h('em', {}, english(meaning))),
    h('dl.stats', {}, stat('Time', formatTime(pr.elapsedMs)), stat('Hints', String(pr.hints)), stat('Blots', String(pr.blots))),
    h('p.marks', {'aria-label': 'Your glyphs: filled by reasoning, half by hint, hollow by Claude'}, glyphRow(p, pr)),
    h('div.row', {}, copy, h('button.btn', {type: 'button', onclick: () => (close(), o.onWatch())}, icon('eye'), h('span', {}, 'Watch Claude decipher it'))),
    fallback,
    copied,
    h('div.row.quiet', {}, next, h('button.btn.ghost', {type: 'button', onclick: () => (close(), ctx.go({name: 'title'}))}, 'Title')),
  );
  close = openModal(body, {label: `${p.lang.name} solved`, kind: 'card', focus: copy});
  announce(`Solved in ${formatTime(pr.elapsedMs)}, ${pr.hints} hints, ${pr.blots} blots.`);
  if (!reducedMotion()) requestAnimationFrame(() => sentence.querySelectorAll<HTMLElement>('.gx').forEach((c) => redraw(c, Number(c.dataset.delay))));
};

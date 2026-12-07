/**
 * Title: today's language, its name written in its own script drawing itself, and the three ways
 * in. The script is the hero; everything else is quiet.
 */
import type {Puzzle} from '../../core/types';
import {Rng} from '../../core/rng';
import type {Ctx, Screen} from '../app';
import {fromHTML, h, icon} from '../dom';
import {drawDuration, glyphSvg, redraw, STROKE_GAP_MS} from '../glyph';
import {currentStreak, dateKey, formatTime, plural} from '../share';
import {reducedMotion} from '../settings';
import {load} from '../storage';
import type {Progress} from '../state';
import {openSettings} from './settings';

const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (d: Date) => `${LONG_DAYS[d.getDay()]} ${d.getDate()} ${LONG_MONTHS[d.getMonth()]}`;

/**
 * The glyphs that "write" the language's name on the title. The script only has glyphs for
 * meanings, so the name is spelled with a fixed, seed-chosen run of its root glyphs: a decoration,
 * not a clue (it never shows what any glyph means).
 */
export const nameGlyphs = (p: Puzzle, count = 3): string[] => {
  const roots = Object.keys(p.lang.script)
    .filter((g) => p.lang.morphemeOf[g]?.includes(':'))
    .sort();
  return new Rng(p.lang.seed ^ 0x5eed).shuffle(roots).slice(0, Math.min(count, roots.length));
};

export const mountTitle = (ctx: Ctx): Screen => {
  const today = ctx.today();
  let p: Puzzle | null = null;
  try {
    p = ctx.engine.daily(today);
  } catch (err) {
    console.warn('daily puzzle failed', err);
  }
  const pr = p ? load<Progress>(`p:${p.id}`) : null;
  const solved = !!pr && pr.id === p?.id && pr.solved;
  const started = !!pr && pr.id === p?.id && !solved && Object.keys(pr.confirmed ?? {}).length > 0;

  const el = h('section.screen.title', {'aria-labelledby': 'title-lang'});
  if (p) el.style.setProperty('--hue', String(p.lang.hue));

  const top = h(
    'header.title-top',
    {},
    h('span.wordmark', {}, 'Glossa'),
    h('button.icon-btn', {type: 'button', 'aria-label': 'Settings', onclick: () => openSettings(ctx)}, icon('settings')),
  );

  const script = h('div.name-script', {'aria-hidden': 'true'});
  if (p) {
    let delay = 300;
    for (const g of nameGlyphs(p)) {
      const shape = p.lang.script[g];
      const cell = h('span.name-glyph');
      cell.append(fromHTML(glyphSvg(shape, 'gl', p!.lang.scriptStyle)));
      script.append(cell);
      cell.dataset.delay = String(delay);
      delay += drawDuration(shape) + STROKE_GAP_MS;
    }
  }

  const play = h(
    'button.btn.primary.big',
    {type: 'button', onclick: () => ctx.go({name: 'puzzle', mode: {kind: 'daily', date: today}}), disabled: !p},
    solved ? "See today's result" : started ? "Continue today's language" : "Today's language",
  );
  const streak = currentStreak(ctx.stats(), dateKey(today));

  const intro = h(
    'div.title-main',
    {},
    h('p.date', {}, longDate(today)),
    script,
    h('h1.lang-name', {id: 'title-lang'}, p?.lang.name ?? 'Glossa'),
    p ? h('p.endonym', {}, h('span.sr-only', {}, 'In its own words: '), h('em', {}, p.lang.endonym)) : null,
    h('p.pitch', {}, 'A language that did not exist yesterday. Read its sentences, work out its glyphs, then write something new in it.'),
    p ? h('p.level', {}, `Tier ${p.tier} of 5, ${p.difficulty.label.toLowerCase()}`) : h('p.level', {}, 'Today’s language could not be made. Try practice.'),
  );

  const actions = h(
    'nav.title-actions',
    {'aria-label': 'Play'},
    play,
    h('div.row', {}, h('button.btn', {type: 'button', onclick: () => ctx.go({name: 'practice'})}, 'Practice'), h('button.btn', {type: 'button', onclick: () => ctx.go({name: 'puzzle', mode: {kind: 'tutorial', n: 1}})}, 'First contact')),
  );

  const foot = h(
    'footer.title-foot',
    {},
    solved && pr ? h('span', {}, `Solved today in ${formatTime(pr.elapsedMs)}`) : null,
    streak > 0 ? h('span', {}, `${plural(streak, 'day')} in a row`) : null,
  );

  el.append(top, intro, actions, foot);

  // The one orchestrated moment on this screen: the name writes itself, stroke by stroke.
  let timers: number[] = [];
  const draw = () => {
    if (reducedMotion()) return;
    for (const cell of script.children) {
      const d = Number((cell as HTMLElement).dataset.delay ?? 0);
      redraw(cell, d);
      const shape = p?.lang.script[nameGlyphs(p!)[[...script.children].indexOf(cell)]];
      if (shape) timers.push(window.setTimeout(() => ctx.sound.stroke(drawDuration(shape)), d));
    }
  };
  requestAnimationFrame(draw);

  return {
    el,
    focus: () => play.focus({preventScroll: true}),
    destroy: () => timers.forEach(clearTimeout),
  };
};

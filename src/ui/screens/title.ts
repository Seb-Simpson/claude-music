/**
 * Title: today's language, its name written in its own script drawing itself, and the three ways
 * in. The script is the hero; everything else is quiet.
 *
 * The screen paints first and generates today's language right after, so first paint never waits
 * on the generator.
 */
import {Rng} from '../../core/rng';
import type {Puzzle} from '../../core/types';
import type {Ctx, Screen} from '../app';
import {fromHTML, h, icon} from '../dom';
import {drawDuration, glyphSvg, redraw, STROKE_GAP_MS} from '../glyph';
import {reducedMotion} from '../settings';
import {currentStreak, dateKey, formatTime, plural} from '../share';
import type {Progress} from '../state';
import {load} from '../storage';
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
  const el = h('section.screen.title', {'aria-labelledby': 'title-lang', 'aria-busy': 'true'});
  const script = h('div.name-script', {'aria-hidden': 'true'});
  const name = h('h1.lang-name', {id: 'title-lang'}, h('span.sr-only', {}, 'Making today’s language'));
  const endonym = h('p.endonym');
  const level = h('p.level');
  const play = h('button.btn.primary.big', {type: 'button', disabled: true, onclick: () => ctx.go({name: 'puzzle', mode: {kind: 'daily', date: today}})}, "Today's language");
  const foot = h('footer.title-foot');

  el.append(
    h('header.title-top', {}, h('span.wordmark', {}, 'Glossa'), h('button.icon-btn', {type: 'button', 'aria-label': 'Settings', onclick: () => openSettings(ctx)}, icon('settings'))),
    h(
      'div.title-main',
      {},
      h('p.date', {}, longDate(today)),
      script,
      name,
      endonym,
      h('p.pitch', {}, 'A language that did not exist yesterday. Read its sentences, work out its glyphs, then write something new in it.'),
      level,
    ),
    h(
      'nav.title-actions',
      {'aria-label': 'Play'},
      play,
      h('div.row', {}, h('button.btn', {type: 'button', onclick: () => ctx.go({name: 'practice'})}, 'Practice'), h('button.btn', {type: 'button', onclick: () => ctx.go({name: 'puzzle', mode: {kind: 'tutorial', n: 1}})}, 'First contact')),
    ),
    foot,
  );

  const timers: number[] = [];
  const fill = () => {
    let p: Puzzle;
    try {
      p = ctx.puzzle({kind: 'daily', date: today});
    } catch (err) {
      console.warn('daily puzzle failed', err);
      name.textContent = 'Glossa';
      level.textContent = 'Today’s language could not be made. Try practice.';
      el.removeAttribute('aria-busy');
      return;
    }
    const pr = load<Progress>(`p:${p.id}`);
    const solved = pr?.id === p.id && pr.solved;
    const started = pr?.id === p.id && !solved && Object.keys(pr.confirmed ?? {}).length > 0;
    el.style.setProperty('--hue', String(p.lang.hue));
    name.textContent = p.lang.name;
    endonym.replaceChildren(h('span.sr-only', {}, 'In its own words: '), h('em', {}, p.lang.endonym));
    level.textContent = `Tier ${p.tier} of 5, ${p.difficulty.label.toLowerCase()}`;
    play.disabled = false;
    play.textContent = solved ? "See today's language again" : started ? "Continue today's language" : "Today's language";
    const streak = currentStreak(ctx.stats(), dateKey(today));
    foot.replaceChildren();
    if (solved && pr) foot.append(h('span', {}, `Solved today in ${formatTime(pr.elapsedMs)}`));
    if (streak > 0) foot.append(h('span', {}, `${plural(streak, 'day')} in a row`));
    el.removeAttribute('aria-busy');

    // The one orchestrated moment on this screen: the name writes itself, stroke by stroke.
    let delay = 200;
    const motion = !reducedMotion();
    for (const g of nameGlyphs(p)) {
      const shape = p.lang.script[g];
      const cell = h('span.name-glyph', {}, fromHTML(glyphSvg(shape, 'gl', p.lang.scriptStyle)));
      script.append(cell);
      if (motion) {
        redraw(cell, delay);
        const ms = drawDuration(shape);
        timers.push(window.setTimeout(() => ctx.sound.stroke(ms), delay));
        delay += ms + STROKE_GAP_MS;
      }
    }
    if (document.activeElement === document.body && document.documentElement.dataset.input === 'keys') play.focus({preventScroll: true});
  };
  // Let the shell paint, then generate.
  requestAnimationFrame(() => timers.push(window.setTimeout(fill, 0)));

  return {
    el,
    focus: () => (play.disabled ? undefined : play.focus({preventScroll: true})),
    destroy: () => timers.forEach(clearTimeout),
  };
};

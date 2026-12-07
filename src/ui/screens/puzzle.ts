/**
 * The puzzle screen: the corpus of tablets, the glossary and assignment panel, the task, hints,
 * and Watch Claude. Phone: corpus scrolls, the panel is a bottom sheet. Laptop: two columns.
 *
 * Rendering is mostly incremental: glyph elements are built once and updated in place
 * (refreshGlyph), so ink animations are not interrupted by re-renders.
 */
import {english} from '../../core/realize';
import type {GlyphId, Meaning, MorphemeKey, Puzzle, Step, Technique, Word} from '../../core/types';
import type {Ctx, Mode, Screen} from '../app';
import {announce, fromHTML, h, icon, wait} from '../dom';
import {drawDuration, glyphSvg, redraw} from '../glyph';
import {openModal} from '../modal';
import {morphemeSvg, sceneSvg} from '../ports';
import {reducedMotion} from '../settings';
import {dateKey, plural, recordDaily} from '../share';
import {load, remove, save} from '../storage';
import {
  addFact,
  answerWords,
  candidatesFor,
  completeTask,
  confirm,
  describeFact,
  displayGloss,
  draftAdd,
  draftBack,
  draftRemove,
  draftSpace,
  draftWords,
  knownCount,
  type Progress,
  refuse,
  restoreProgress,
  romaniseWord,
  spokenGloss,
  syllablesOf,
} from '../state';
import {renderProse, type TextCtx} from '../text';
import {plainText} from '../tokens';
import {framed, sceneFrame, type Frame} from '../sceneframe';
import {openSettings} from './settings';
import {openSolved} from './solved';

const TECHNIQUE_NAME: Record<Technique, string> = {
  lone: 'The only one left',
  cooccur: 'Seen together',
  affix: 'A grammar marker',
  exclude: 'Last one standing',
  order: 'Word order',
  adjpos: 'Where adjectives go',
  affixpos: 'Prefix or suffix',
};

const GROUPS: [string, (k: MorphemeKey) => boolean][] = [
  ['Things', (k) => k.startsWith('n:')],
  ['Actions', (k) => k.startsWith('v:')],
  ['Qualities', (k) => k.startsWith('a:')],
  ['Grammar', (k) => !k.includes(':')],
];

/** First-contact coaching: at most one short line, keyed to what the player has done. */
const coachLine = (n: number, pr: Progress, p: Puzzle, selected: GlyphId | null, tab: string): string | null => {
  const known = knownCount(p, pr);
  if (pr.solved) return null;
  if (n === 1) {
    if (!selected && known === 0) return 'Tap a glyph. Everywhere it appears lights up.';
    if (known === 0) return 'Which picture is in every lit sentence? Pick it.';
    if (known < p.glossary.length && tab !== 'task') return null;
    return tab === 'task' ? 'Tap glyphs to write the new scene, then check.' : 'Now open the task.';
  }
  if (n === 2 && known === 0) return 'Here the words come in a different order.';
  if (n === 3 && known === 0) return 'Some glyphs change a word rather than name a thing.';
  return null;
};

export const mountPuzzle = (ctx: Ctx, mode: Mode): Screen => {
  let p: Puzzle;
  try {
    p = ctx.puzzle(mode);
  } catch (err) {
    console.error(err);
    const el = h(
      'section.screen.message',
      {},
      h('h1', {}, 'This language could not be made'),
      h('p', {}, 'Something went wrong while generating it. Try another from practice.'),
      h('button.btn', {type: 'button', onclick: () => ctx.go({name: 'title'})}, 'Back to title'),
    );
    return {el};
  }
  return new PuzzleView(ctx, mode, p).screen();
};

class PuzzleView {
  pr: Progress;
  selected: GlyphId | null = null;
  tab: 'glyphs' | 'task' = 'glyphs';
  hint: {step: Step; level: 1 | 2 | 3} | null = null;
  refusal: {glyph: GlyphId; reason: string} | null = null;
  taskVerdict: {ok: boolean; reason: string} | null = null;
  lastAttempt = '';
  watch: Watch | null = null;
  revealAll = false;
  sheetState: 'peek' | 'half' | 'full' = 'peek';
  glyphNum = new Map<GlyphId, number>();
  /** Every element that shows a glyph, so status changes update everywhere at once. */
  views = new Map<GlyphId, Set<HTMLElement>>();
  corpusOrder: HTMLButtonElement[] = [];
  tiles = new Map<GlyphId, HTMLButtonElement>();
  tablets: HTMLElement[] = [];
  runningSince = 0;
  timers: number[] = [];
  disposers: (() => void)[] = [];
  frame!: Frame;
  /** A scene in this puzzle's shared frame (same scale in every tablet). */
  scene = (m: Meaning, title = false) => framed(sceneSvg(m, {title}), this.frame);

  el = h('section.screen.puzzle');
  head = h('header.pz-head');
  coach = h('p.coach', {'aria-live': 'polite'});
  corpus = h('main.corpus', {'aria-label': 'Sentences'});
  panel = h('aside.panel', {'aria-label': 'Glossary and task'});
  grip = h('button.grip', {type: 'button', 'aria-label': 'Expand panel', 'aria-expanded': 'false'}, h('span.grip-bar'));
  hintBox = h('div.hint-card', {hidden: true});
  tabsEl = h('div.tabs', {role: 'tablist', 'aria-label': 'Panel'});
  tabGlyphs = h('button.tab', {type: 'button', role: 'tab', id: 'tab-glyphs', 'aria-controls': 'pane-glyphs'});
  tabTask = h('button.tab', {type: 'button', role: 'tab', id: 'tab-task', 'aria-controls': 'pane-task'});
  paneGlyphs = h('div.pane', {role: 'tabpanel', id: 'pane-glyphs', 'aria-labelledby': 'tab-glyphs'});
  paneTask = h('div.pane', {role: 'tabpanel', id: 'pane-task', 'aria-labelledby': 'tab-task'});
  assign = h('div.assign', {hidden: true});
  allHead = h('h2.pane-h', {hidden: true}, 'All glyphs');
  /** Wide screens: the goal stays in view under the glossary. */
  peek = h('div.task-peek');
  glossary = h('div.glossary', {role: 'group', 'aria-label': 'Glossary: every glyph'});
  notes = h('div.notes');
  watchPane = h('div.watch-pane', {hidden: true});
  progressEl = h('span.progress');
  blotsEl = h('span.blots');
  hintBtn = h('button.btn.hint-btn', {type: 'button'});

  constructor(
    public ctx: Ctx,
    public mode: Mode,
    public p: Puzzle,
  ) {
    this.pr = restoreProgress(p, load(`p:${p.id}`));
    p.glossary.forEach((g, i) => this.glyphNum.set(g, i + 1));
    ctx.sound.setLanguageKey(p.lang.seed);
    this.el.style.setProperty('--hue', String(p.lang.hue));
    if (this.pr.solved) this.revealAll = true;
    this.frame = sceneFrame([...p.corpus.map((s) => s.meaning), ...p.tasks.flatMap((t) => (t.kind === 'write' ? [t.meaning] : t.choices))]);
    this.build();
  }

  // ---------------------------------------------------------------------------------- helpers
  known = (g: GlyphId): MorphemeKey | undefined => {
    if (this.watch) return this.watch.known[g];
    if (this.revealAll) return this.p.lang.morphemeOf[g];
    return this.pr.confirmed[g];
  };
  num = (g: GlyphId) => this.glyphNum.get(g) ?? 0;
  textCtx = (): TextCtx => ({puzzle: this.p, glyphNumber: this.num, known: (g) => !!this.known(g), onSentence: (i) => this.flashSentence(i)});
  prose = (text: string) => renderProse(text, this.textCtx());
  plain = (text: string) => plainText(text, this.num, spokenGloss);
  isWide = () => matchMedia('(min-width: 960px)').matches;
  motion = () => !reducedMotion();
  later = (fn: () => void, ms: number) => this.timers.push(window.setTimeout(fn, ms));

  save() {
    this.tick();
    save(`p:${this.p.id}`, this.pr);
    if (this.p.id.startsWith('practice-')) {
      // Keep progress for the last few practice puzzles only, so storage never grows without bound.
      const recent = (load<string[]>('practice-recent') ?? []).filter((id) => id !== this.p.id);
      recent.unshift(this.p.id);
      for (const old of recent.splice(12)) remove(`p:${old}`);
      save('practice-recent', recent);
    }
  }
  /** Fold running time into elapsedMs. The clock runs only while visible and unsolved. */
  tick() {
    const now = performance.now();
    if (this.runningSince && !this.pr.solved) this.pr.elapsedMs += now - this.runningSince;
    this.runningSince = document.hidden || this.pr.solved ? 0 : now;
  }

  glyphLabel(g: GlyphId) {
    const k = this.known(g);
    return k ? `glyph ${this.num(g)}, means ${spokenGloss(k)}` : `glyph ${this.num(g)}, unknown`;
  }

  /** A glyph cell with interlinear lines (pronunciation, gloss), registered for updates. */
  glyphCell(g: GlyphId, tag: 'button' | 'span', cls: string, attrs: Record<string, string | number> = {}) {
    const el = h(tag === 'button' ? 'button' : 'span', {class: `gx ${cls}`, 'data-g': g, ...(tag === 'button' ? {type: 'button'} : {role: 'img'}), ...attrs});
    el.append(fromHTML(glyphSvg(this.p.lang.script[g], 'gl', this.p.lang.scriptStyle)), h('span.ro', {'aria-hidden': 'true'}), h('span.ig', {'aria-hidden': 'true'}));
    this.register(g, el);
    this.paintGlyph(g, el);
    return el;
  }
  register(g: GlyphId, el: HTMLElement) {
    if (!this.views.has(g)) this.views.set(g, new Set());
    this.views.get(g)!.add(el);
  }
  paintGlyph(g: GlyphId, el: HTMLElement) {
    const k = this.known(g);
    el.classList.toggle('known', !!k);
    el.classList.toggle('sel', this.selected === g);
    el.classList.toggle('hinted', !!k && this.pr.how[g] === 'hint');
    const ro = el.querySelector('.ro');
    const ig = el.querySelector('.ig');
    if (ro) ro.textContent = k ? (this.p.lang.sound[k] ?? '') : '';
    if (ig) {
      const d = k ? displayGloss(k) : null;
      ig.textContent = d ? d.text : '';
      ig.classList.toggle('gram', !!d?.grammatical);
    }
    if (!el.dataset.labelFixed) el.setAttribute('aria-label', this.glyphLabel(g));
    if (el.matches('.gx.corpus-g, .tile')) el.setAttribute('aria-pressed', String(this.selected === g));
  }
  refreshGlyph(g: GlyphId) {
    for (const el of this.views.get(g) ?? []) {
      if (!el.isConnected) this.views.get(g)!.delete(el);
      else this.paintGlyph(g, el);
    }
  }
  refreshAllGlyphs() {
    for (const g of this.views.keys()) this.refreshGlyph(g);
  }

  // ------------------------------------------------------------------------------------ build
  build() {
    const {p} = this;
    // Header
    const back = h('button.icon-btn', {type: 'button', 'aria-label': 'Back to title', onclick: () => this.ctx.go({name: 'title'})}, icon('back'));
    const more = h('button.icon-btn', {type: 'button', 'aria-label': 'More: watch Claude, settings', onclick: () => this.openMenu()}, icon('more'));
    this.hintBtn.append(icon('hint'), h('span', {}, 'Hint'));
    this.hintBtn.addEventListener('click', () => this.hintStep());
    const tierText = this.mode.kind === 'tutorial' ? `First contact, ${this.mode.n} of 3` : `Tier ${p.tier}, ${p.difficulty.label.toLowerCase()}`;
    this.head.append(
      back,
      h('div.pz-title', {}, h('h1', {}, p.lang.name), h('p.pz-sub', {}, h('span.tier-text', {}, tierText), this.progressEl, this.blotsEl)),
      this.hintBtn,
      more,
    );

    // Corpus
    p.corpus.forEach((s, si) => {
      const insc = h('div.inscription', {role: 'group', 'aria-label': `Inscription ${si + 1}`});
      s.words.forEach((w, wi) => {
        const word = h('span.word');
        w.glyphs.forEach((g, gi) => {
          const b = this.glyphCell(g, 'button', 'corpus-g', {tabindex: -1, 'data-s': si, 'data-w': wi, 'data-i': gi}) as HTMLButtonElement;
          b.addEventListener('click', (e) => this.onGlyph(g, b, (e as MouseEvent).detail === 0));
          this.corpusOrder.push(b);
          word.append(b);
        });
        insc.append(word);
      });
      const scene = h('figure.scene', {html: this.scene(s.meaning, true)});
      const tablet = h('article.tablet', {'data-s': si, 'aria-label': `Sentence ${si + 1}`}, h('span.snum', {'aria-hidden': 'true'}, String(si + 1)), h('div.slab', {}, scene, insc));
      this.tablets.push(tablet);
      this.corpus.append(tablet);
    });
    if (this.corpusOrder[0]) this.corpusOrder[0].tabIndex = 0;

    // Panel
    this.tabGlyphs.addEventListener('click', () => this.setTab('glyphs'));
    this.tabTask.addEventListener('click', () => this.setTab('task'));
    this.tabsEl.append(this.tabGlyphs, this.tabTask);
    this.tabsEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        this.setTab(this.tab === 'glyphs' ? 'task' : 'glyphs');
        (this.tab === 'glyphs' ? this.tabGlyphs : this.tabTask).focus();
        e.preventDefault();
        e.stopPropagation();
      }
    });
    for (const g of p.glossary) {
      const t = this.glyphCell(g, 'button', 'tile', {tabindex: -1}) as HTMLButtonElement;
      t.addEventListener('click', (e) => this.onGlyph(g, t, (e as MouseEvent).detail === 0));
      this.tiles.set(g, t);
      this.glossary.append(t);
    }
    this.tiles.get(p.glossary[0])!.tabIndex = 0;
    this.paneGlyphs.append(this.assign, this.allHead, this.glossary, this.notes, this.peek);
    const sheetBody = h('div.sheet-body', {}, this.hintBox, this.tabsEl, this.paneGlyphs, this.paneTask, this.watchPane);
    this.panel.append(this.grip, sheetBody);
    this.setupSheet(sheetBody);

    this.el.append(this.head, this.coach, h('div.pz-body', {}, this.corpus, this.panel));
    this.corpus.addEventListener('keydown', (e) => this.rove(e, this.corpusOrder, true));
    this.glossary.addEventListener('keydown', (e) => this.rove(e, [...this.tiles.values()], false));

    this.setTab(this.pr.solved ? 'task' : 'glyphs');
    this.renderStatus();
    this.renderAssign();
    this.renderNotes();
    this.renderPeek();

    // Clock and saving.
    this.runningSince = document.hidden || this.pr.solved ? 0 : performance.now();
    const onVis = () => {
      this.tick();
      if (document.hidden) this.save();
    };
    const onHide = () => this.save();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    this.disposers.push(() => document.removeEventListener('visibilitychange', onVis), () => window.removeEventListener('pagehide', onHide));

    // The arrival: the corpus inscriptions write themselves once, tablet by tablet.
    if (this.motion()) {
      requestAnimationFrame(() =>
        this.tablets.forEach((t, i) => {
          redraw(t.querySelector('.inscription')!, 120 + i * 140);
        }),
      );
      this.later(() => this.ctx.sound.stroke(600), 120);
    }
  }

  screen(): Screen {
    return {
      el: this.el,
      focus: () => this.corpusOrder[0]?.focus({preventScroll: true}),
      destroy: () => {
        this.save();
        this.watch?.stop();
        this.timers.forEach(clearTimeout);
        this.disposers.forEach((d) => d());
        document.documentElement.style.removeProperty('--sheet-visible');
      },
      key: (e) => this.onKey(e),
    };
  }

  // -------------------------------------------------------------------------------- the sheet
  /** Phone bottom sheet with three snap points; on wide screens it is a static column. */
  setupSheet(body: HTMLElement) {
    const setState = (s: 'peek' | 'half' | 'full') => {
      this.sheetState = s;
      this.panel.dataset.sheet = s;
      this.grip.setAttribute('aria-expanded', String(s !== 'peek'));
      this.grip.setAttribute('aria-label', s === 'full' ? 'Collapse panel' : 'Expand panel');
      this.updateSheetSpace();
    };
    this.setSheet = setState;
    setState('peek');
    // Drag on the grip; a tap cycles peek → half → full → peek.
    let startY = 0, startT = 0, dragging = false, moved = false, base = 0;
    this.grip.addEventListener('pointerdown', (e) => {
      if (this.isWide()) return;
      dragging = true;
      moved = false;
      startY = e.clientY;
      startT = performance.now();
      base = this.panel.getBoundingClientRect().top;
      this.grip.setPointerCapture(e.pointerId);
    });
    this.grip.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      this.panel.classList.add('dragging');
      const top = Math.max(innerHeight * 0.1, base + dy);
      this.panel.style.setProperty('--drag-top', `${top}px`);
    });
    const end = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      this.panel.classList.remove('dragging');
      this.panel.style.removeProperty('--drag-top');
      if (!moved) return;
      const dy = e.clientY - startY;
      const v = dy / Math.max(1, performance.now() - startT); // px per ms
      const order: ('peek' | 'half' | 'full')[] = ['peek', 'half', 'full'];
      let i = order.indexOf(this.sheetState);
      if (v < -0.5 || dy < -80) i = Math.min(2, i + (dy < -innerHeight * 0.35 ? 2 : 1));
      else if (v > 0.5 || dy > 80) i = Math.max(0, i - (dy > innerHeight * 0.35 ? 2 : 1));
      setState(order[i]);
    };
    this.grip.addEventListener('pointerup', end);
    this.grip.addEventListener('pointercancel', end);
    this.grip.addEventListener('click', () => {
      if (moved) return;
      setState(this.sheetState === 'peek' ? 'half' : this.sheetState === 'half' ? 'full' : 'peek');
    });
    // Keep the corpus clear of the sheet as it resizes.
    const ro = new ResizeObserver(() => this.updateSheetSpace());
    ro.observe(body);
    this.disposers.push(() => ro.disconnect());
  }
  setSheet: (s: 'peek' | 'half' | 'full') => void = () => {};
  updateSheetSpace() {
    const root = document.documentElement;
    if (this.isWide()) return root.style.removeProperty('--sheet-visible');
    requestAnimationFrame(() => {
      const visible = Math.max(0, innerHeight - this.panel.getBoundingClientRect().top);
      root.style.setProperty('--sheet-visible', `${Math.round(visible)}px`);
    });
  }
  raiseSheet() {
    if (!this.isWide() && this.sheetState === 'peek') this.setSheet('half');
  }

  // ------------------------------------------------------------------------------- selection
  onGlyph(g: GlyphId, from: HTMLElement, viaKeys: boolean) {
    if (this.watch) return;
    if (this.tab === 'task' && from.classList.contains('tile') && this.currentTask()?.kind === 'write' && !this.pr.tasksDone[this.taskIndex()]) {
      this.draft(draftAdd(this.draftOf(), g));
      this.ctx.sound.place();
      return;
    }
    if (from.classList.contains('corpus-g')) this.setRoving(this.corpusOrder, from as HTMLButtonElement);
    if (from.classList.contains('tile')) this.setRoving([...this.tiles.values()], from as HTMLButtonElement);
    this.select(this.selected === g && !viaKeys ? null : g);
    if (this.selected && viaKeys) {
      const chip = this.assign.querySelector<HTMLElement>('.chip:not([aria-disabled="true"])') ?? this.assign.querySelector<HTMLElement>('.assign-close');
      chip?.focus();
    }
  }

  select(g: GlyphId | null) {
    const prev = this.selected;
    this.selected = g;
    if (prev) this.refreshGlyph(prev);
    if (g) {
      this.refreshGlyph(g);
      this.ctx.sound.select();
      if (this.tab !== 'glyphs') this.setTab('glyphs');
      this.raiseSheet();
      if (g !== prev) this.paneGlyphs.parentElement?.scrollTo({top: 0});
      // The main reasoning aid: every instance lights up; tablets without it step back.
      const has = new Set(this.corpusOrder.filter((b) => b.dataset.g === g).map((b) => Number(b.dataset.s)));
      this.tablets.forEach((t, i) => t.classList.toggle('dim', !has.has(i)));
      if (this.motion()) for (const el of this.views.get(g) ?? []) el.animate([{transform: 'scale(1)'}, {transform: 'scale(1.08)'}, {transform: 'scale(1)'}], {duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)'});
      announce(`${this.glyphLabel(g)}. Appears in ${plural(has.size, 'sentence')}.`);
    } else this.tablets.forEach((t) => t.classList.remove('dim'));
    if (this.refusal && this.refusal.glyph !== g) this.refusal = null;
    this.renderAssign();
    this.renderCoach();
  }

  setRoving(list: HTMLButtonElement[], el: HTMLButtonElement) {
    for (const b of list) b.tabIndex = b === el ? 0 : -1;
  }
  /** Arrow keys move between glyphs; in the corpus Up/Down jump between sentences. */
  rove(e: KeyboardEvent, list: HTMLButtonElement[], corpus: boolean) {
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    let j = -1;
    if (e.key === 'ArrowRight') j = Math.min(list.length - 1, i + 1);
    else if (e.key === 'ArrowLeft') j = Math.max(0, i - 1);
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = list.length - 1;
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && corpus) {
      const s = Number(list[i].dataset.s) + (e.key === 'ArrowDown' ? 1 : -1);
      j = list.findIndex((b) => Number(b.dataset.s) === s);
      if (j < 0) j = i;
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !corpus) {
      // Move by visual row in the glossary grid.
      const top = list[i].offsetTop, left = list[i].offsetLeft;
      const rows = list.filter((b) => (e.key === 'ArrowDown' ? b.offsetTop > top : b.offsetTop < top));
      const row = e.key === 'ArrowDown' ? Math.min(...rows.map((b) => b.offsetTop)) : Math.max(...rows.map((b) => b.offsetTop));
      const cands = rows.filter((b) => b.offsetTop === row).sort((a, b) => Math.abs(a.offsetLeft - left) - Math.abs(b.offsetLeft - left));
      j = cands.length ? list.indexOf(cands[0]) : i;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    this.setRoving(list, list[j]);
    list[j].focus();
    list[j].scrollIntoView({block: 'nearest', behavior: this.motion() ? 'smooth' : 'auto'});
  }

  // ------------------------------------------------------------------------------- assigning
  renderAssign() {
    const g = this.selected;
    this.assign.hidden = !g;
    this.allHead.hidden = !g;
    this.assign.replaceChildren();
    if (!g) return;
    const {p, pr} = this;
    const k = this.known(g);
    const where = [...new Set(this.corpusOrder.filter((b) => b.dataset.g === g).map((b) => Number(b.dataset.s)))];
    const count = this.corpusOrder.filter((b) => b.dataset.g === g).length;
    const big = this.glyphCell(g, 'span', 'big');
    big.dataset.labelFixed = '1';
    big.setAttribute('aria-hidden', 'true');
    const refs = h('span.refs');
    where.forEach((s, i) => {
      if (i) refs.append(i === where.length - 1 ? ' and ' : ', ');
      refs.append(h('button.sref', {type: 'button', onclick: () => this.flashSentence(s)}, String(s + 1)));
    });
    const headText = h(
      'div.assign-text',
      {},
      h('h2.assign-h', {}, `Glyph ${this.num(g)}`),
      h('p.where', {}, `Appears ${count === 1 ? 'once' : `${count} times`}, in ${where.length === 1 ? 'sentence' : 'sentences'} `, refs),
    );
    const close = h('button.icon-btn.assign-close', {type: 'button', 'aria-label': 'Close glyph', onclick: () => this.deselect()}, icon('close'));
    this.assign.append(h('div.assign-head', {}, big, headText, close));

    if (k) {
      const how = this.watch ? 'Shown by Claude.' : pr.how[g] === 'hint' ? 'From a hint.' : pr.how[g] === 'claude' ? 'Shown by Claude.' : pr.how[g] === 'reason' ? 'Your deduction.' : 'Revealed on solving.';
      const d = displayGloss(k);
      this.assign.append(
        h('p.meaning', {}, 'Means ', d.grammatical ? h('span.gloss.gram', {}, spokenGloss(k)) : h('em.gloss', {}, d.text), ', pronounced ', h('span.pron', {}, p.lang.sound[k] ?? ''), '. ', h('span.how', {}, how)),
      );
      return;
    }

    if (this.refusal?.glyph === g) {
      const r = h('div.refusal', {role: 'status'}, h('span.blot-mark', {'aria-hidden': 'true'}), h('p', {}, this.prose(this.refusal.reason)));
      this.assign.append(r);
    } else {
      this.assign.append(h('p.ask', {}, 'What does it mean? Pick the meaning that fits every sentence it is in.'));
    }

    const cands = candidatesFor(p, pr, g).filter((c) => c.state !== 'taken');
    let n = 0;
    for (const [label, test] of GROUPS) {
      const inGroup = cands.filter((c) => test(c.key));
      if (!inGroup.length) continue;
      const grid = h('div.chips', {role: 'group', 'aria-label': label});
      for (const c of inGroup) {
        const d = displayGloss(c.key);
        const refused = c.state === 'refused';
        const idx = refused ? 0 : ++n;
        const chip = h(
          'button.chip',
          {
            type: 'button',
            'data-k': c.key,
            'aria-disabled': refused ? 'true' : null,
            'aria-label': `${spokenGloss(c.key)}${refused ? ', ruled out' : ''}`,
            'aria-keyshortcuts': idx && idx <= 9 ? String(idx) : null,
            onclick: () => !refused && this.guess(g, c.key, chip),
          },
          h('span.pict', {html: morphemeSvg(c.key)}),
          d.grammatical ? h('span.gloss.gram', {}, c.key === 'obj' ? 'object' : c.key) : h('em.gloss', {}, d.text),
          idx && idx <= 9 ? h('kbd.key', {'aria-hidden': 'true'}, String(idx)) : null,
        );
        if (refused) chip.classList.add('refused');
        grid.append(chip);
      }
      this.assign.append(h('h3.group-h', {}, label), grid);
    }
    this.assign.addEventListener('keydown', this.chipKeys);
  }
  /** Arrow keys between chips. */
  chipKeys = (e: KeyboardEvent) => {
    const chips = [...this.assign.querySelectorAll<HTMLElement>('.chip')];
    const i = chips.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : -2;
    if (j === -2) return;
    chips[Math.max(0, Math.min(chips.length - 1, j))].focus();
    e.preventDefault();
    e.stopPropagation();
  };

  deselect() {
    const g = this.selected;
    this.select(null);
    if (g) {
      const back = this.corpusOrder.find((b) => b.tabIndex === 0 && b.dataset.g === g) ?? this.tiles.get(g);
      back?.focus({preventScroll: true});
    }
  }

  guess(g: GlyphId, k: MorphemeKey, chip: HTMLElement) {
    const {p, pr, ctx} = this;
    const v = ctx.engine.checkGuess(p, g, k);
    if (v.ok) {
      confirm(pr, g, k, 'reason');
      this.refusal = null;
      ctx.sound.place();
      ctx.sound.decipher(knownCount(p, pr));
      this.inkIn(g);
      announce(`Glyph ${this.num(g)} means ${spokenGloss(k)}, pronounced ${p.lang.sound[k] ?? ''}.`);
      this.afterProgress();
      // Keep focus somewhere sensible: the glyph's tile.
      if (document.activeElement === chip || !document.activeElement || document.activeElement === document.body) this.assign.querySelector<HTMLElement>('.assign-close')?.focus({preventScroll: true});
    } else {
      const counted = refuse(pr, g, k);
      this.refusal = {glyph: g, reason: v.reason};
      ctx.sound.refuse();
      if (this.motion()) chip.animate([{transform: 'translateX(0)'}, {transform: 'translateX(-5px)'}, {transform: 'translateX(4px)'}, {transform: 'translateX(-2px)'}, {transform: 'translateX(0)'}], {duration: 280, easing: 'ease-out'});
      this.later(() => {
        this.renderAssign();
        this.renderStatus(counted);
        this.assign.querySelector<HTMLElement>('.chip:not([aria-disabled="true"])')?.focus({preventScroll: true});
      }, this.motion() ? 240 : 0);
      announce(`Not ${spokenGloss(k)}. ${this.plain(v.reason)}`);
      this.save();
    }
  }

  /** The deciphered glyph inks in everywhere, in the language's colour, stroke by stroke. */
  inkIn(g: GlyphId, stagger = true, withSound = true) {
    this.refreshGlyph(g);
    const shape = this.p.lang.script[g];
    if (!this.motion()) return;
    let i = 0;
    for (const el of this.views.get(g) ?? []) {
      redraw(el, stagger ? i++ * 70 : 0);
      el.classList.remove('just-inked');
      void el.offsetWidth;
      el.classList.add('just-inked');
    }
    if (withSound) this.ctx.sound.stroke(drawDuration(shape));
  }

  afterProgress() {
    this.renderAssign();
    this.renderStatus();
    this.renderNotes();
    this.renderCoach();
    if (this.tab === 'task') this.renderTask();
    this.save();
    if (knownCount(this.p, this.pr) === this.p.glossary.length && !this.pr.solved) {
      this.tabTask.classList.add('beckon');
      announce('Every glyph is read. The task is ready.');
    }
  }

  renderStatus(newBlot = false) {
    const {p, pr} = this;
    const k = knownCount(p, pr);
    this.progressEl.textContent = `${k} of ${p.glossary.length} glyphs`;
    this.tabGlyphs.replaceChildren(h('span', {}, 'Glossary'), h('span.count', {}, `${k}/${p.glossary.length}`));
    const done = pr.tasksDone.filter(Boolean).length;
    this.tabTask.replaceChildren(h('span', {}, p.tasks.length > 1 ? 'Tasks' : 'Task'), pr.solved ? h('span.count', {}, icon('check', 'icon tiny')) : p.tasks.length > 1 ? h('span.count', {}, `${done}/${p.tasks.length}`) : '');
    this.blotsEl.replaceChildren();
    this.blotsEl.setAttribute('aria-label', plural(pr.blots, 'blot'));
    this.blotsEl.hidden = pr.blots === 0;
    for (let i = 0; i < Math.min(pr.blots, 5); i++) {
      const b = h('span.blot-mark', {'aria-hidden': 'true'});
      if (newBlot && i === Math.min(pr.blots, 5) - 1) b.classList.add('fresh');
      this.blotsEl.append(b);
    }
    if (pr.blots > 5) this.blotsEl.append(h('span.blot-more', {'aria-hidden': 'true'}, `+${pr.blots - 5}`));
  }

  renderPeek() {
    const {p, pr} = this;
    this.peek.replaceChildren();
    if (pr.solved) return;
    const ti = this.taskIndex();
    const t = p.tasks[ti];
    const preview =
      t.kind === 'write'
        ? h('figure.scene', {html: this.scene(t.meaning)})
        : h('div.inscription.peek-insc', {}, ...t.words.map((w) => h('span.word', {}, ...w.glyphs.map((g) => fromHTML(glyphSvg(p.lang.script[g], 'gl', p.lang.scriptStyle))))));
    this.peek.append(
      h('h2.pane-h', {}, p.tasks.length > 1 ? `Task ${ti + 1} of ${p.tasks.length}` : 'Your task'),
      h('p.peek-ask', {}, t.kind === 'write' ? `Write this scene in ${p.lang.name}.` : 'Read this inscription and pick its scene.'),
      preview,
      h('button.btn.small', {type: 'button', onclick: () => this.setTab('task')}, t.kind === 'write' ? 'Start writing' : 'Start reading'),
    );
  }

  renderNotes() {
    const facts = (this.watch ? this.watch.facts : this.pr.facts).map(describeFact).filter(Boolean) as string[];
    this.notes.replaceChildren();
    if (!facts.length) return;
    this.notes.append(h('h2.pane-h', {}, 'Grammar'), h('ul.facts', {}, ...facts.map((f) => h('li', {}, f))));
  }

  renderCoach() {
    const line = this.mode.kind === 'tutorial' ? coachLine(this.mode.n, this.pr, this.p, this.selected, this.tab) : null;
    this.coach.hidden = !line;
    if (line && this.coach.textContent !== line) this.coach.textContent = line;
  }

  flashSentence(i: number) {
    const t = this.tablets[i];
    if (!t) return;
    t.scrollIntoView({block: 'center', behavior: this.motion() ? 'smooth' : 'auto'});
    t.classList.remove('flash');
    void t.offsetWidth;
    t.classList.add('flash');
    if (!this.isWide() && this.sheetState === 'full') this.setSheet('half');
    const first = this.corpusOrder.find((b) => Number(b.dataset.s) === i);
    if (first) {
      this.setRoving(this.corpusOrder, first);
      first.focus({preventScroll: true});
    }
  }

  setTab(t: 'glyphs' | 'task') {
    this.tab = t;
    this.tabGlyphs.setAttribute('aria-selected', String(t === 'glyphs'));
    this.tabTask.setAttribute('aria-selected', String(t === 'task'));
    this.tabGlyphs.tabIndex = t === 'glyphs' ? 0 : -1;
    this.tabTask.tabIndex = t === 'task' ? 0 : -1;
    this.paneGlyphs.hidden = t !== 'glyphs';
    this.paneTask.hidden = t !== 'task';
    if (t === 'task') {
      this.tabTask.classList.remove('beckon');
      if (this.selected) this.select(null);
      this.renderTask();
      this.raiseSheet();
    }
    this.renderCoach();
  }

  // ------------------------------------------------------------------------------------ hints
  hintStep() {
    const {ctx, p, pr} = this;
    if (this.watch || pr.solved) return;
    if (!this.hint) {
      const step = ctx.engine.nextHint(p, pr.confirmed, pr.facts);
      if (!step) {
        this.showHint(null);
        return;
      }
      pr.hints++;
      this.hint = {step, level: 1};
      this.renderStatus();
      this.save();
    } else if (this.hint.level < 3) this.hint.level = (this.hint.level + 1) as 2 | 3;
    ctx.sound.hint();
    this.showHint(this.hint);
  }

  showHint(hint: {step: Step; level: 1 | 2 | 3} | null) {
    if (this.selected) this.select(null);
    const box = this.hintBox;
    box.replaceChildren();
    box.hidden = false;
    this.raiseSheet();
    const close = h('button.icon-btn', {type: 'button', 'aria-label': 'Close hint', onclick: () => this.closeHint()}, icon('close'));
    if (!hint) {
      box.append(h('div.hint-row', {}, h('p', {}, 'Nothing more to deduce from the glyphs. Try the task.'), close));
      return;
    }
    const {step, level} = hint;
    const ev = [...new Set(step.evidence)].sort((a, b) => a - b);
    this.tablets.forEach((t, i) => t.classList.toggle('evidence', ev.includes(i)));
    if (ev.length) this.tablets[ev[0]].scrollIntoView({block: 'center', behavior: this.motion() ? 'smooth' : 'auto'});
    const steps = h('ol.hint-levels', {'aria-label': 'Hint level'}, ...[1, 2, 3].map((n) => h('li', {class: n <= level ? 'on' : ''}, h('span.sr-only', {}, `Level ${n}${n <= level ? ', open' : ''}`))));
    let body: HTMLElement;
    let action: HTMLElement | null = null;
    if (level === 1) {
      const refs = h('span');
      ev.forEach((s, i) => {
        if (i) refs.append(i === ev.length - 1 ? ' and ' : ', ');
        refs.append(h('button.sref', {type: 'button', onclick: () => this.flashSentence(s)}, `sentence ${s + 1}`));
      });
      body = h('p', {}, ev.length ? h('span', {}, 'Look closely at ', refs, '.') : 'Look at the glossary as a whole.');
      action = h('button.btn.small', {type: 'button', onclick: () => this.hintStep()}, 'Show the reasoning');
    } else if (level === 2) {
      body = h('p', {}, this.prose(step.text));
      action = h('button.btn.small', {type: 'button', onclick: () => this.hintStep()}, step.fact.kind === 'glyph' ? 'Apply it' : 'Note it');
    } else {
      body = h('p', {}, this.prose(step.text));
      this.applyStep(step, 'hint');
      action = null;
      this.later(() => this.closeHint(), 1400);
    }
    box.append(h('div.hint-row', {}, steps, close), body);
    if (action) box.append(action);
    announce(level === 1 ? body.textContent ?? '' : this.plain(step.text));
    (action ?? close).focus({preventScroll: true});
  }

  closeHint() {
    this.hint = null;
    this.hintBox.hidden = true;
    this.hintBox.replaceChildren();
    this.tablets.forEach((t) => t.classList.remove('evidence'));
  }

  applyStep(step: Step, how: 'hint' | 'claude') {
    const f = step.fact;
    if (f.kind === 'glyph') {
      if (confirm(this.pr, f.glyph, f.morpheme, how)) {
        this.ctx.sound.decipher(knownCount(this.p, this.pr));
        this.inkIn(f.glyph);
      }
    } else addFact(this.pr, f);
    this.afterProgress();
  }

  // ------------------------------------------------------------------------------------- task
  taskIndex() {
    const i = this.pr.tasksDone.findIndex((d) => !d);
    return i < 0 ? this.p.tasks.length - 1 : i;
  }
  currentTask() {
    return this.p.tasks[this.taskIndex()];
  }
  draftOf() {
    return this.pr.drafts[this.taskIndex()] ?? [[]];
  }
  draft(d: GlyphId[][]) {
    this.pr.drafts[this.taskIndex()] = d;
    this.taskVerdict = null;
    // The task pane is rebuilt; keep keyboard focus on the same control.
    const a = document.activeElement as HTMLElement | null;
    const sel = !a || !this.paneTask.contains(a) ? null : a.closest('.picker') && a.dataset.g ? `.picker .tile[data-g="${a.dataset.g}"]` : a.closest('.draft-tools') ? `.draft-tools [aria-label="${a.getAttribute('aria-label') ?? ''}"], .draft-tools .check` : '.picker .tile';
    this.renderTask();
    if (sel) {
      const el = this.paneTask.querySelector<HTMLElement>(sel);
      if (el?.matches('.tile')) this.setRoving([...this.paneTask.querySelectorAll<HTMLButtonElement>('.picker .tile')], el as HTMLButtonElement);
      (el?.matches(':disabled') ? this.paneTask.querySelector<HTMLElement>('.picker .tile') : el)?.focus({preventScroll: true});
    }
    this.save();
  }

  renderTask() {
    const {p, pr} = this;
    const ti = this.taskIndex();
    const task = p.tasks[ti];
    const pane = this.paneTask;
    pane.replaceChildren();
    if (p.tasks.length > 1) pane.append(h('h2.pane-h', {}, `Task ${ti + 1} of ${p.tasks.length}`));

    if (task.kind === 'write') {
      const done = pr.tasksDone[ti];
      pane.append(
        h('p.task-ask', {}, done ? 'Written.' : `Write this scene in ${p.lang.name}.`),
        h('figure.scene.task-scene', {html: this.scene(task.meaning, true)}),
      );
      const words = done ? answerWords(p, ti).map((w) => w.glyphs) : this.draftOf();
      const draftEl = h('div.draft', {role: 'group', 'aria-label': 'Your sentence'});
      words.forEach((w, wi) => {
        const word = h('span.word.draft-word', {class: wi === words.length - 1 && !done ? 'current' : ''});
        w.forEach((g, gi) => {
          const cell = this.glyphCell(g, done ? 'span' : 'button', 'draft-g');
          if (!done) {
            cell.dataset.labelFixed = '1';
            cell.setAttribute('aria-label', `Remove ${this.glyphLabel(g)}`);
            cell.addEventListener('click', () => {
              this.draft(draftRemove(this.draftOf(), wi, gi));
              this.ctx.sound.select();
            });
          }
          word.append(cell);
        });
        if (!done && wi === words.length - 1) word.append(h('span.caret', {'aria-hidden': 'true'}));
        draftEl.append(word);
      });
      if (!done && words.every((w) => !w.length)) draftEl.append(h('span.draft-empty', {}, 'Tap glyphs below to write.'));
      pane.append(draftEl);
      if (done) {
        pane.append(h('p.reading', {}, h('span.pron', {}, answerWords(p, ti).map((w) => romaniseWord(p, w)).join(' ')), h('em.gloss', {}, english(task.meaning))));
        return;
      }
      const empty = draftWords(this.draftOf()).length === 0;
      pane.append(
        h(
          'div.draft-tools',
          {},
          h('button.btn.small', {type: 'button', onclick: () => (this.draft(draftSpace(this.draftOf())), this.ctx.sound.select()), 'aria-label': 'New word', 'aria-keyshortcuts': 'Space'}, icon('space'), h('span', {}, 'New word')),
          h('button.btn.small', {type: 'button', onclick: () => this.draft(draftBack(this.draftOf())), 'aria-label': 'Delete last glyph', 'aria-keyshortcuts': 'Backspace', disabled: empty && this.draftOf().length <= 1}, icon('backspace'), h('span', {}, 'Delete')),
          h('button.btn.primary.small.check', {type: 'button', onclick: () => this.checkWrite(), disabled: empty}, 'Check'),
        ),
      );
      if (this.taskVerdict && !this.taskVerdict.ok) pane.append(h('div.refusal', {role: 'status'}, h('span.blot-mark', {'aria-hidden': 'true'}), h('p', {}, this.prose(this.taskVerdict.reason))));
      const picker = h('div.glossary.picker', {role: 'group', 'aria-label': 'Glyphs to write with'});
      const list: HTMLButtonElement[] = [];
      for (const g of p.glossary) {
        const t = this.glyphCell(g, 'button', 'tile', {tabindex: list.length ? -1 : 0}) as HTMLButtonElement;
        t.dataset.labelFixed = '1';
        t.setAttribute('aria-label', `Write ${this.glyphLabel(g)}`);
        t.addEventListener('click', () => {
          this.draft(draftAdd(this.draftOf(), g));
          this.ctx.sound.place();
        });
        list.push(t);
        picker.append(t);
      }
      picker.addEventListener('keydown', (e) => this.rove(e, list, false));
      pane.append(h('h3.group-h', {}, 'Glyphs'), picker);
    } else {
      const done = pr.tasksDone[ti];
      pane.append(h('p.task-ask', {}, done ? 'Read.' : 'Which scene does this inscription show?'));
      const insc = h('div.inscription.task-insc', {role: 'group', 'aria-label': 'Inscription to read'});
      task.words.forEach((w: Word) => {
        const word = h('span.word');
        w.glyphs.forEach((g) => word.append(this.glyphCell(g, 'span', 'read-g')));
        insc.append(word);
      });
      pane.append(insc);
      if (this.taskVerdict && !this.taskVerdict.ok) pane.append(h('div.refusal', {role: 'status'}, h('span.blot-mark', {'aria-hidden': 'true'}), h('p', {}, this.prose(this.taskVerdict.reason))));
      const choices = h('div.choices', {role: 'group', 'aria-label': 'Scenes'});
      task.choices.forEach((m, ci) => {
        const b = h(
          'button.choice',
          {type: 'button', 'aria-label': `Scene ${ci + 1}: ${english(m)}`, disabled: done, onclick: () => this.checkRead(ci)},
          h('span.choice-n', {'aria-hidden': 'true'}, String(ci + 1)),
          h('span.scene', {html: this.scene(m)}),
        );
        if (done && ci === task.answer) b.classList.add('right');
        choices.append(b);
      });
      pane.append(choices);
    }
  }

  checkWrite() {
    const ti = this.taskIndex();
    const words = draftWords(this.draftOf());
    const v = this.ctx.engine.checkTask(this.p, ti, words);
    this.taskDone(ti, v, JSON.stringify(words));
  }
  checkRead(ci: number) {
    const ti = this.taskIndex();
    this.taskDone(ti, this.ctx.engine.checkTask(this.p, ti, ci), `read:${ci}`);
  }
  taskDone(ti: number, v: {ok: true} | {ok: false; reason: string}, attempt: string) {
    if (v.ok) {
      this.taskVerdict = null;
      this.ctx.sound.place();
      const solved = completeTask(this.pr, ti);
      this.save();
      if (solved) void this.celebrate(ti);
      else {
        announce('Correct. On to the next task.');
        this.renderTask();
        this.renderStatus();
        this.renderPeek();
      }
    } else {
      const fresh = attempt !== this.lastAttempt;
      this.lastAttempt = attempt;
      if (fresh) this.pr.blots++;
      this.taskVerdict = v;
      this.ctx.sound.refuse();
      this.renderTask();
      this.renderStatus(fresh);
      this.save();
      announce(`Not yet. ${this.plain(v.reason)}`);
      this.paneTask.querySelector<HTMLElement>('.check, .choice')?.focus({preventScroll: true});
    }
  }

  /** The solve: remaining glyphs ink in across the corpus, the language speaks, the card rises. */
  async celebrate(ti: number) {
    const {p, pr, ctx} = this;
    this.tick();
    this.closeHint();
    this.select(null);
    if (this.mode.kind === 'daily') ctx.setStats(recordDaily(ctx.stats(), dateKey(this.mode.date)));
    const unknown = p.glossary.filter((g) => !pr.confirmed[g]);
    this.revealAll = true;
    this.renderTask();
    this.renderStatus();
    ctx.sound.solve();
    const task = p.tasks[ti];
    announce(`Solved. ${english(task.kind === 'write' ? task.meaning : task.choices[task.answer])}.`);
    if (this.motion()) {
      unknown.forEach((g, i) => this.later(() => this.inkIn(g, false, false), i * 90));
      // The answer glows word by word as the language speaks it.
      const cells = [...this.paneTask.querySelectorAll<HTMLElement>('.draft .gx, .task-insc .gx')];
      const words = answerWords(p, ti);
      const speaking = ctx.sound.speak(syllablesOf(p, words), 110);
      cells.forEach((c, i) => this.later(() => c.classList.add('spoken'), 350 + i * 260));
      await Promise.race([speaking, wait(Math.max(1600, cells.length * 260 + 900))]);
    } else {
      unknown.forEach((g) => this.refreshGlyph(g));
      await ctx.sound.speak(syllablesOf(p, answerWords(p, ti)), 110).catch(() => {});
    }
    this.refreshAllGlyphs();
    this.openCard();
  }

  openCard() {
    openSolved(this.ctx, {
      puzzle: this.p,
      progress: this.pr,
      mode: this.mode,
      onWatch: () => this.startWatch(),
    });
  }

  // ------------------------------------------------------------------------------------ menu
  openMenu() {
    let close = () => {};
    const items = h(
      'div.menu',
      {},
      h(
        'div.sheet-head',
        {},
        h('div', {}, h('h2', {}, this.p.lang.name), h('p.mi-sub', {}, this.mode.kind === 'tutorial' ? `First contact, ${this.mode.n} of 3` : `Tier ${this.p.tier} of 5, ${this.p.difficulty.label.toLowerCase()}`)),
        h('button.icon-btn', {type: 'button', 'aria-label': 'Close menu', onclick: () => close()}, icon('close')),
      ),
      h(
        'button.menu-item',
        {type: 'button', onclick: () => (close(), this.pr.solved ? this.startWatch() : this.confirmWatch())},
        icon('eye'),
        h('span', {}, h('span.mi-title', {}, 'Watch Claude decipher it'), h('span.mi-sub', {}, this.pr.solved ? 'See the whole chain of reasoning.' : 'Reveals the answer. Your result will say so.')),
      ),
      this.pr.solved ? h('button.menu-item', {type: 'button', onclick: () => (close(), this.openCard())}, icon('check'), h('span', {}, h('span.mi-title', {}, 'Your result'))) : null,
      h('button.menu-item', {type: 'button', onclick: () => (close(), openSettings(this.ctx))}, icon('settings'), h('span', {}, h('span.mi-title', {}, 'Settings'))),
      h('button.menu-item', {type: 'button', onclick: () => (close(), this.ctx.go({name: 'title'}))}, icon('back'), h('span', {}, h('span.mi-title', {}, 'Back to title'))),
    );
    close = openModal(items, {label: 'Menu', kind: 'sheet'});
  }

  confirmWatch() {
    let close = () => {};
    const go = h('button.btn.primary', {type: 'button', onclick: () => (close(), this.startWatch())}, 'Watch Claude');
    const body = h(
      'div.confirm',
      {},
      h('h2', {}, 'Watch Claude decipher it?'),
      h('p', {}, 'Claude will work through the sentences step by step and reveal every glyph it reaches. Your result will be marked as helped.'),
      h('div.row', {}, go, h('button.btn', {type: 'button', onclick: () => close()}, 'Keep trying')),
    );
    close = openModal(body, {label: 'Watch Claude', kind: 'card', focus: go});
  }

  // ---------------------------------------------------------------------------- Watch Claude
  startWatch() {
    if (this.watch) return;
    this.closeHint();
    this.select(null);
    if (!this.pr.solved) {
      this.pr.assisted = true;
      this.save();
    }
    const steps = this.ctx.engine.solveSteps(this.p);
    this.watch = new Watch(this, steps);
    this.panel.classList.add('watching');
    this.el.classList.add('watching');
    this.watchPane.hidden = false;
    this.tabsEl.hidden = true;
    this.paneGlyphs.hidden = this.paneTask.hidden = true;
    this.hintBtn.disabled = true;
    this.raiseSheet();
    this.refreshAllGlyphs();
    this.watch.render();
    this.watch.play();
  }

  endWatch() {
    const w = this.watch;
    if (!w) return;
    w.stop();
    // What Claude showed stays shown: glyphs it reached become known, marked as Claude's.
    if (!this.pr.solved) {
      for (const [g, k] of Object.entries(w.known)) if (k) confirm(this.pr, g, k, 'claude');
      for (const f of w.facts) addFact(this.pr, f);
    }
    this.watch = null;
    this.panel.classList.remove('watching');
    this.el.classList.remove('watching');
    this.watchPane.hidden = true;
    this.watchPane.replaceChildren();
    this.tabsEl.hidden = false;
    this.hintBtn.disabled = false;
    this.tablets.forEach((t) => t.classList.remove('evidence', 'dim'));
    this.setTab(this.tab);
    this.refreshAllGlyphs();
    this.afterProgress();
    (this.tab === 'glyphs' ? this.tabGlyphs : this.tabTask).focus({preventScroll: true});
  }

  // ------------------------------------------------------------------------------------ keys
  onKey(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement;
    if (t.matches('input, textarea')) return false;
    if (this.watch) return this.watch.key(e);
    if (e.key === 'Escape') {
      if (this.hint) return this.closeHint(), true;
      if (this.selected) return this.deselect(), true;
      if (!this.isWide() && this.sheetState !== 'peek') return this.setSheet('peek'), true;
      return false;
    }
    if (/^[1-9]$/.test(e.key) && this.selected && !this.known(this.selected) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const chip = this.assign.querySelector<HTMLElement>(`.chip[aria-keyshortcuts="${e.key}"]`);
      chip?.click();
      return !!chip;
    }
    if (this.tab === 'task' && this.currentTask()?.kind === 'write' && !this.pr.tasksDone[this.taskIndex()]) {
      if (e.key === 'Backspace') return this.draft(draftBack(this.draftOf())), true;
      if (e.key === ' ' && t.closest('.picker')) return this.draft(draftSpace(this.draftOf())), true;
    }
    if (/^[1-9]$/.test(e.key) && this.tab === 'task' && this.currentTask()?.kind === 'read') {
      const b = this.paneTask.querySelectorAll<HTMLButtonElement>('.choice')[Number(e.key) - 1];
      b?.click();
      return !!b;
    }
    if (e.key === '?' || e.key === 'h') return this.hintStep(), true;
    return false;
  }
}

/** Plays engine.solveSteps as a captioned walkthrough over the corpus. */
class Watch {
  i = -1;
  known: Partial<Record<GlyphId, MorphemeKey>> = {};
  facts: import('../../core/types').Fact[] = [];
  playing = false;
  speed = 1;
  timer = 0;
  caption = h('div.watch-caption', {'aria-live': 'polite'});
  counter = h('p.watch-count');
  playBtn = h('button.icon-btn.play', {type: 'button'});
  speedBtn = h('button.btn.small.speed', {type: 'button'});

  constructor(
    public v: PuzzleView,
    public steps: Step[],
  ) {
    const prev = h('button.icon-btn', {type: 'button', 'aria-label': 'Previous step', onclick: () => this.go(this.i - 1)}, icon('prev'));
    const next = h('button.icon-btn', {type: 'button', 'aria-label': 'Next step', onclick: () => this.go(this.i + 1)}, icon('next'));
    this.playBtn.addEventListener('click', () => (this.playing ? this.pause() : this.play()));
    this.speedBtn.addEventListener('click', () => {
      this.speed = this.speed === 1 ? 1.5 : this.speed === 1.5 ? 2 : 1;
      this.renderControls();
      if (this.playing) this.schedule();
    });
    const done = h('button.btn.small', {type: 'button', onclick: () => v.endWatch()}, 'Done');
    v.watchPane.replaceChildren(
      h('div.watch-head', {}, h('h2.pane-h', {}, 'Claude, deciphering'), this.counter),
      this.caption,
      h('div.watch-controls', {}, prev, this.playBtn, next, this.speedBtn, done),
    );
    this.renderControls();
  }

  /** Recompute what is known after step i, so stepping backwards is exact. */
  go(i: number) {
    const n = this.steps.length;
    const j = Math.max(-1, Math.min(n - 1, i));
    const forward = j === this.i + 1;
    this.i = j;
    this.known = {};
    this.facts = [];
    for (const s of this.steps.slice(0, j + 1)) {
      if (s.fact.kind === 'glyph') this.known[s.fact.glyph] = s.fact.morpheme;
      else this.facts.push(s.fact);
    }
    this.v.refreshAllGlyphs();
    this.v.renderNotes();
    const step = this.steps[j];
    if (step && forward) {
      if (step.fact.kind === 'glyph') {
        this.v.inkIn(step.fact.glyph);
        this.v.ctx.sound.decipher(Object.keys(this.known).length);
      } else this.v.ctx.sound.hint();
    }
    this.render();
    if (j >= n - 1) this.pause();
    else if (this.playing) this.schedule();
  }

  render() {
    const step = this.steps[this.i];
    const ev = step ? step.evidence : [];
    this.v.tablets.forEach((t, k) => {
      t.classList.toggle('evidence', ev.includes(k));
      t.classList.toggle('dim', !!step && ev.length > 0 && !ev.includes(k));
    });
    if (ev.length) this.v.tablets[Math.min(...ev)].scrollIntoView({block: 'nearest', behavior: this.v.motion() ? 'smooth' : 'auto'});
    this.counter.textContent = step ? `Step ${this.i + 1} of ${this.steps.length}` : `${this.steps.length} steps`;
    this.caption.replaceChildren();
    if (!step) {
      this.caption.append(h('p.watch-intro', {}, 'Claude reads the sentences with nothing known, and writes down only what the evidence proves.'));
    } else {
      this.caption.append(h('p.technique', {}, TECHNIQUE_NAME[step.technique] ?? step.technique), h('p.watch-text', {}, this.v.prose(step.text)));
      if (this.i === this.steps.length - 1) this.caption.append(h('p.watch-end', {}, 'Every glyph the task needs is now proven.'));
    }
    this.renderControls();
  }

  renderControls() {
    this.playBtn.replaceChildren(icon(this.playing ? 'pause' : 'play'));
    this.playBtn.setAttribute('aria-label', this.playing ? 'Pause' : 'Play');
    this.speedBtn.textContent = `${this.speed}×`;
    this.speedBtn.setAttribute('aria-label', `Speed ${this.speed} times`);
  }

  /** Time to read a caption: longer steps linger. */
  dwell() {
    const step = this.steps[this.i + 1] ?? this.steps[this.i];
    const len = step ? this.v.plain(step.text).length : 40;
    return (this.i < 0 ? 1400 : 2200 + len * 30) / this.speed;
  }
  schedule() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.go(this.i + 1), this.dwell());
  }
  play() {
    if (this.i >= this.steps.length - 1) this.go(-1);
    this.playing = true;
    this.renderControls();
    this.schedule();
  }
  pause() {
    this.playing = false;
    clearTimeout(this.timer);
    this.renderControls();
  }
  stop() {
    this.pause();
  }
  key(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') return this.v.endWatch(), true;
    if (e.key === 'ArrowRight' && !(e.target as HTMLElement).closest('.corpus')) return this.pause(), this.go(this.i + 1), true;
    if (e.key === 'ArrowLeft' && !(e.target as HTMLElement).closest('.corpus')) return this.pause(), this.go(this.i - 1), true;
    if (e.key === 'k' || (e.key === ' ' && !(e.target as HTMLElement).matches('button'))) return this.playing ? this.pause() : this.play(), true;
    return false;
  }
}

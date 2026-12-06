import './style.css';
import {Sound} from './audio/audio';
import {FX_BIRTH, FX_KILL, FX_RIPPLE, FX_SPECIES, type Camera, type Effect, Renderer} from './render/renderer';
import {fromJson, type GenomeJson} from './sim/genome';
import starterJson from './sim/starters.json';
import {DT, type Creature, type SimEvent, World} from './sim/world';
import {updateGuide} from './ui/guide';
import {updateInspector} from './ui/inspector';
import {$, esc, hueColor} from './ui/util';

const STARTERS = (starterJson as GenomeJson[]).map(fromJson);
const MAX_STEPS_PER_FRAME = 24;
const FOLLOW_ZOOM = 2.4;

// ───────────────────────── setup ─────────────────────────
const canvas = $('sea') as HTMLCanvasElement;
let renderer: Renderer;
try {
  renderer = new Renderer(canvas);
} catch (err) {
  console.error(err);
  $('fallback').hidden = false;
  $('intro').hidden = true;
  throw err;
}
const sound = new Sound();

/** The sea is sized to the screen at about 1.25 world units per CSS pixel, within limits. */
const makeWorld = (mode: 'evolved' | 'random') => {
  const cssW = window.innerWidth, cssH = window.innerHeight;
  let w = cssW * 1.25, h = cssH * 1.25;
  const area = w * h;
  const k = Math.sqrt(Math.min(2.2e6, Math.max(0.75e6, area)) / area);
  w = Math.round(w * k);
  h = Math.round(h * k);
  const seed = (Math.random() * 2 ** 31) | 0;
  return new World({width: w, height: h, seed, initial: Math.round((w * h) / 16000), starters: mode === 'evolved' ? STARTERS : undefined});
};

let world = makeWorld('evolved');
let speed = 1;
let paused = false;
let started = false;
let selected: Creature | null = null;
let following = false;
let effects: Effect[] = [];
let acc = 0;
let last = performance.now() / 1000;
let zoom = 1;
const cam: Camera = {x: world.width / 2, y: world.height / 2, viewW: world.width, viewH: world.height};

// ───────────────────────── camera ─────────────────────────
const baseView = () => {
  const cssW = window.innerWidth, cssH = window.innerHeight;
  const scale = Math.max(cssW / world.width, cssH / world.height); // cover the screen
  return {w: cssW / scale, h: cssH / scale};
};

const resize = () => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.resize(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
};
window.addEventListener('resize', resize);
resize();

const wrapNear = (v: number, ref: number, size: number) => v - size * Math.round((v - ref) / size);

const updateCamera = (dt: number) => {
  const targetZoom = following && selected ? FOLLOW_ZOOM : 1;
  zoom += (targetZoom - zoom) * (1 - Math.exp(-dt * 3));
  const v = baseView();
  cam.viewW = v.w / zoom;
  cam.viewH = v.h / zoom;
  const tx = following && selected ? selected.x : world.width / 2;
  const ty = following && selected ? selected.y : world.height / 2;
  const k = 1 - Math.exp(-dt * (following ? 4 : 2));
  cam.x = wrapNear(cam.x, tx, world.width);
  cam.y = wrapNear(cam.y, ty, world.height);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
};

const screenToWorld = (sx: number, sy: number) => ({
  x: world.wrapX(cam.x + (sx / window.innerWidth - 0.5) * cam.viewW),
  y: world.wrapY(cam.y + (sy / window.innerHeight - 0.5) * cam.viewH),
});
const screenXOf = (x: number) => 0.5 + wrapNear(x - cam.x, 0, world.width) / cam.viewW;

// ───────────────────────── events → effects, toasts, sound ─────────────────────────
const toast = (html: string, hue?: number) => {
  const list = $('toasts');
  const li = document.createElement('li');
  li.innerHTML = (hue !== undefined ? `<span class="dot" style="background:${hueColor(hue)}"></span>` : '') + html;
  list.prepend(li);
  while (list.children.length > 3) list.lastElementChild!.remove();
  setTimeout(() => li.remove(), 6200);
};

const handleEvents = (events: SimEvent[], now: number) => {
  for (const e of events) {
    if (e.type === 'birth') effects.push({x: e.x, y: e.y, radius: 26, born: now, duration: 0.9, hue: e.hue, kind: FX_BIRTH});
    else if (e.type === 'kill') effects.push({x: e.x, y: e.y, radius: 38, born: now, duration: 0.75, hue: e.hue, kind: FX_KILL});
    else if (e.type === 'species') {
      effects.push({x: e.x, y: e.y, radius: 150, born: now, duration: 2.4, hue: e.hue, kind: FX_SPECIES});
      if (world.t > 2) toast(`New species: <i>${esc(e.name)}</i>`, e.hue);
    } else if (e.type === 'extinct') {
      const sp = world.species.get(e.speciesId);
      if (sp && sp.peak >= 5) toast(`<i>${esc(e.name)}</i> has gone extinct`, sp.hue);
    }
  }
  if (effects.length > 220) effects = effects.slice(-220);
  sound.update(events, (x) => screenXOf(x));
};

// ───────────────────────── input ─────────────────────────
let down: {x: number; y: number; t: number; id: number} | null = null;
canvas.addEventListener('pointerdown', (e) => {
  down = {x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId};
});
canvas.addEventListener('pointerup', (e) => {
  if (!down || down.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  if (moved > 12 || !started) return;
  const p = screenToWorld(e.clientX, e.clientY);
  const slop = 14 * (cam.viewW / window.innerWidth); // ~14 CSS px of forgiveness for fingers
  const hit = world.creatureAt(p.x, p.y, slop);
  if (hit) select(hit);
  else {
    world.feed(p.x, p.y);
    effects.push({x: p.x, y: p.y, radius: 80, born: performance.now() / 1000, duration: 1.3, hue: 0.45, kind: FX_RIPPLE});
  }
});

const select = (c: Creature | null) => {
  selected = c;
  $('inspector').hidden = !c;
  if (c) $('guide').hidden = true;
  if (!c) setFollow(false);
  if (c) updateInspector(world, c);
};
const setFollow = (on: boolean) => {
  following = on && !!selected;
  $('i-follow').setAttribute('aria-pressed', String(following));
  $('i-follow').textContent = following ? 'Following' : 'Follow';
  renderer.clearTrails();
};

$('i-close').addEventListener('click', () => select(null));
$('i-follow').addEventListener('click', () => setFollow(!following));
$('i-feed').addEventListener('click', () => {
  if (!selected) return;
  const a = selected.angle;
  world.feed(selected.x + Math.cos(a) * 60, selected.y + Math.sin(a) * 60, 25);
});
$('g-close').addEventListener('click', () => ($('guide').hidden = true));
$('b-guide').addEventListener('click', () => {
  const g = $('guide');
  g.hidden = !g.hidden;
  if (!g.hidden) {
    select(null);
    updateGuide(world);
  }
});

const setPaused = (p: boolean) => {
  paused = p;
  $('b-pause').classList.toggle('paused', p);
  $('b-pause').setAttribute('aria-label', p ? 'Play' : 'Pause');
};
$('b-pause').addEventListener('click', () => setPaused(!paused));
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) =>
  b.addEventListener('click', () => {
    speed = Number(b.dataset.speed);
    document.querySelectorAll('[data-speed]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  }),
);
$('b-sound').addEventListener('click', async () => {
  const on = !sound.enabled;
  try {
    if (on) await sound.start();
    else sound.stop();
  } catch {
    /* audio refused: leave it off */
  }
  $('b-sound').setAttribute('aria-pressed', String(sound.enabled));
  $('b-sound').setAttribute('aria-label', sound.enabled ? 'Sound off' : 'Sound on');
});
window.addEventListener('keydown', (e) => {
  if (e.key === ' ' && (e.target as HTMLElement).tagName !== 'BUTTON') setPaused(!paused);
  if (e.key === 'Escape') select(null);
});

const restart = (mode: 'evolved' | 'random') => {
  world = makeWorld(mode);
  effects = [];
  select(null);
  $('guide').hidden = true;
  cam.x = world.width / 2;
  cam.y = world.height / 2;
  renderer.clearTrails();
  toast(mode === 'evolved' ? 'A new sea, seeded with evolved lineages' : 'A new sea of random brains. Give it a few minutes at 12×.');
};
document.querySelectorAll<HTMLButtonElement>('[data-restart]').forEach((b) =>
  b.addEventListener('click', () => restart(b.dataset.restart as 'evolved' | 'random')),
);
document.querySelectorAll<HTMLButtonElement>('[data-start]').forEach((b) =>
  b.addEventListener('click', async () => {
    if (b.dataset.start === 'random') restart('random');
    started = true;
    $('intro').classList.add('leaving');
    setTimeout(() => ($('intro').hidden = true), 900);
    try {
      await sound.start();
    } catch {
      /* no audio */
    }
    $('b-sound').setAttribute('aria-pressed', String(sound.enabled));
  }),
);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sound.stop();
  else if ($('b-sound').getAttribute('aria-pressed') === 'true') void sound.start();
  last = performance.now() / 1000;
});

// ───────────────────────── loop ─────────────────────────
let uiClock = 0;
let guideClock = 0;
const frame = (ms: number) => {
  const now = ms / 1000;
  const dt = Math.min(now - last, 0.25);
  last = now;

  if (!paused) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= DT && steps < MAX_STEPS_PER_FRAME) {
      world.step();
      acc -= DT;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) acc = 0; // device can't keep up: drop time rather than spiral
  }
  const events = world.events;
  world.events = [];
  handleEvents(events, now);

  if (selected && !selected.alive) {
    toast(selected.kills || selected.children ? `It died, leaving ${selected.children} children` : 'It died');
    select(null);
  }
  updateCamera(dt);
  renderer.render(world, paused ? 1 : Math.min(1, acc / DT), cam, now, dt, selected?.id ?? -1, effects);
  effects = effects.filter((e) => now - e.born < e.duration);

  uiClock += dt;
  if (uiClock > 0.12) {
    uiClock = 0;
    const living = [...world.species.values()].filter((s) => s.count > 0).length;
    $('s-alive').textContent = String(world.creatures.length);
    $('s-species').textContent = String(living);
    $('s-gen').textContent = String(world.stats.maxGeneration);
    $('s-hunters').textContent = String(world.creatures.filter((c) => c.genome.diet >= 0.55).length);
    if (selected) updateInspector(world, selected);
  }
  guideClock += dt;
  if (guideClock > 1 && !$('guide').hidden) {
    guideClock = 0;
    updateGuide(world);
  }
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

// Expose for debugging and automated checks.
(window as unknown as {lumen: object}).lumen = {get world() { return world; }, select, restart};

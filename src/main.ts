import './style.css';
import {Sound} from './audio/audio';
import {FX_BIRTH, FX_KILL, FX_RIPPLE, FX_SPECIES, type Camera, type Effect, Renderer} from './render/renderer';
import {fromJson, type GenomeJson} from './sim/genome';
import starterJson from './sim/starters.json';
import {DT, type Creature, type SimEvent, World} from './sim/world';
import {updateGuide} from './ui/guide';
import {updateInspector} from './ui/inspector';
import {$, esc} from './ui/util';

const STARTERS = (starterJson as GenomeJson[]).map(fromJson);
const MAX_STEPS_PER_FRAME = 24;
const FOLLOW_ZOOM = 3;
const MIN_ZOOM = 1, MAX_ZOOM = 4;
const ROAM_SPEED = 11; // world units per second: the camera drifts like a diver in a current
const DESCENT = 7.5; // seconds from the surface to the abyss
const IDLE_AFTER = 4; // seconds without input before the controls fade away
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
let phase: 'surface' | 'descending' | 'deep' = 'surface';
let descentStart = 0;
let rise = 0;
let selected: Creature | null = null;
let following = false;
let effects: Effect[] = [];
let acc = 0;
let last = performance.now() / 1000;
const bootAt = last;
let zoom = 1.8;
let userZoom = 1.8;
const roam = {x: world.width / 2, y: world.height / 2};
const cam: Camera = {x: world.width / 2, y: world.height / 2, viewW: world.width, viewH: world.height};

// ───────────────────────── resolution ─────────────────────────
// Render scale adapts to the device: if frames run long, draw fewer pixels.
// ?scale=0.75 pins the render scale (used for screenshots on slow software renderers).
const pinnedScale = Number(new URLSearchParams(location.search).get('scale')) || 0;
let renderScale = pinnedScale || 1;
let frameEma = 1 / 60;
let lastScaleChange = 0;
const resize = () => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.resize(Math.max(2, Math.round(window.innerWidth * dpr * renderScale)), Math.max(2, Math.round(window.innerHeight * dpr * renderScale)));
};
window.addEventListener('resize', resize);
resize();
const adaptResolution = (dt: number, now: number) => {
  frameEma += (dt - frameEma) * 0.05;
  if (pinnedScale || now - lastScaleChange < 2.5 || now - bootAt < 3) return;
  const next = frameEma > 1 / 38 ? renderScale - 0.15 : frameEma < 1 / 58 && renderScale < 1 ? renderScale + 0.1 : renderScale;
  const clamped = Math.min(1, Math.max(0.5, next));
  if (clamped !== renderScale) {
    renderScale = clamped;
    lastScaleChange = now;
    resize();
  }
};

// ───────────────────────── camera ─────────────────────────
const baseView = () => {
  const cssW = window.innerWidth, cssH = window.innerHeight;
  const scale = Math.max(cssW / world.width, cssH / world.height); // cover the screen
  return {w: cssW / scale, h: cssH / scale};
};

const wrapNear = (v: number, ref: number, size: number) => v - size * Math.round((v - ref) / size);

const updateCamera = (dt: number, now: number) => {
  const follow = following && selected;
  const drift = reducedMotion ? 0 : 1;
  if (follow) {
    // Lead slightly in the direction of travel, so the creature swims into the frame, and keep
    // it in the part of the screen the inspector leaves open (above the sheet on phones, left
    // of the panel on wide screens).
    const narrow = window.innerWidth <= 720;
    const sx = narrow ? 0 : Math.min(0.2, 200 / window.innerWidth);
    const sy = narrow ? 0.2 : 0;
    roam.x = wrapNear(selected!.x + selected!.vx * 0.35 + sx * cam.viewW, roam.x, world.width);
    roam.y = wrapNear(selected!.y + selected!.vy * 0.35 + sy * cam.viewH, roam.y, world.height);
  } else if (!dragging) {
    // Otherwise the camera roams on a slow, wandering course; the sea is a torus, so forever.
    const heading = now * 0.011 + Math.sin(now * 0.037) * 1.3;
    roam.x += Math.cos(heading) * ROAM_SPEED * dt * drift;
    roam.y += Math.sin(heading) * ROAM_SPEED * dt * drift;
  }
  const targetZoom = follow ? Math.max(FOLLOW_ZOOM, userZoom) : userZoom * (1 + 0.02 * Math.sin(now * 0.05) * drift);
  zoom += (targetZoom - zoom) * (1 - Math.exp(-dt * (follow ? 2.2 : 3)));
  const v = baseView();
  cam.viewW = v.w / zoom;
  cam.viewH = v.h / zoom;
  const k = dragging ? 1 : 1 - Math.exp(-dt * (follow ? 3 : 2));
  cam.x = wrapNear(cam.x, roam.x, world.width);
  cam.y = wrapNear(cam.y, roam.y, world.height);
  cam.x += (roam.x - cam.x) * k;
  cam.y += (roam.y - cam.y) * k;
};

const screenToWorld = (sx: number, sy: number) => ({
  x: world.wrapX(cam.x + (sx / window.innerWidth - 0.5) * cam.viewW),
  y: world.wrapY(cam.y + (sy / window.innerHeight - 0.5) * cam.viewH),
});
/** Where a world point sits relative to the view: x in -1..1 (for stereo) and distance from centre (0 = centre, 1 = edge). */
const place = (x: number, y: number) => {
  const dx = wrapNear(x - cam.x, 0, world.width) / (cam.viewW / 2);
  const dy = wrapNear(y - cam.y, 0, world.height) / (cam.viewH / 2);
  return {pan: Math.max(-1, Math.min(1, dx)), dist: Math.hypot(dx, dy) / Math.SQRT2};
};

// ───────────────────────── captions ─────────────────────────
// One quiet line at a time, like subtitles in a nature film.
const captionQueue: string[] = [];
let lastSpeciesCaption = -Infinity;
let captionUntil = 0;
const caption = (html: string, front = false) => {
  if (front) captionQueue.unshift(html);
  else captionQueue.push(html);
  if (captionQueue.length > 2) captionQueue.splice(front ? 2 : 0, captionQueue.length - 2);
};
const showCaptions = (now: number) => {
  const el = $('caption');
  if (now < captionUntil) return;
  if (!captionQueue.length) {
    el.classList.remove('on');
    return;
  }
  const html = captionQueue.shift()!;
  el.classList.remove('on');
  void el.offsetWidth; // restart the fade
  el.innerHTML = html;
  el.classList.add('on');
  captionUntil = now + 5.2;
};

// ───────────────────────── events → light, captions, sound ─────────────────────────
const handleEvents = (events: SimEvent[], now: number) => {
  for (const e of events) {
    if (e.type === 'birth') effects.push({x: e.x, y: e.y, radius: 30, born: now, duration: 1.1, hue: e.hue, kind: FX_BIRTH});
    else if (e.type === 'kill') {
      renderer.bodies.noteEaten(e.preyId);
      effects.push({x: e.x, y: e.y, radius: 46, born: now, duration: 0.9, hue: e.preyHue, kind: FX_KILL});
    } else if (e.type === 'species') {
      effects.push({x: e.x, y: e.y, radius: 170, born: now, duration: 2.8, hue: e.hue, kind: FX_SPECIES});
      // New species are announced at most twice a minute, so captions stay rare enough to read.
      if (world.t > 2 && phase === 'deep' && now - lastSpeciesCaption > 30) {
        lastSpeciesCaption = now;
        caption(`A new species branches off: <i>${esc(e.name)}</i>`);
      }
    } else if (e.type === 'extinct') {
      const sp = world.species.get(e.speciesId);
      if (sp && sp.peak >= 5 && phase === 'deep') caption(`The last <i>${esc(e.name)}</i> is gone`);
    }
  }
  if (effects.length > 220) effects = effects.slice(-220);
  if (phase !== 'surface') sound.update(events, place);
};

// ───────────────────────── chrome: idle fade ─────────────────────────
let lastInput = 0;
const wake = () => {
  lastInput = performance.now() / 1000;
  document.body.classList.remove('idle');
};
['pointermove', 'pointerdown', 'keydown', 'wheel'].forEach((t) => window.addEventListener(t, wake, {passive: true}));

// ───────────────────────── input ─────────────────────────
const pointers = new Map<number, {x: number; y: number}>();
let down: {x: number; y: number; id: number} | null = null;
let dragging = false;
let pinchDist = 0;
const setZoom = (z: number) => {
  userZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
};
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pointers.size === 1) down = {x: e.clientX, y: e.clientY, id: e.pointerId};
  else {
    down = null;
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
});
canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev || phase !== 'deep') return;
  const cur = {x: e.clientX, y: e.clientY};
  pointers.set(e.pointerId, cur);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) setZoom(userZoom * (d / pinchDist));
    pinchDist = d;
    return;
  }
  if (down && !dragging && Math.hypot(cur.x - down.x, cur.y - down.y) > 12) {
    dragging = true;
    if (following) setFollow(false);
  }
  if (dragging) {
    roam.x -= ((cur.x - prev.x) / window.innerWidth) * cam.viewW;
    roam.y -= ((cur.y - prev.y) / window.innerHeight) * cam.viewH;
  }
});
const release = (e: PointerEvent) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  const wasDrag = dragging;
  if (pointers.size === 0) dragging = false;
  if (!down || down.id !== e.pointerId) return;
  down = null;
  if (wasDrag || e.type === 'pointercancel' || phase !== 'deep') return;
  const p = screenToWorld(e.clientX, e.clientY);
  const slop = 16 * (cam.viewW / window.innerWidth); // forgiveness for fingers
  const hit = world.creatureAt(p.x, p.y, slop);
  if (hit) {
    select(hit);
    sound.ping(place(hit.x, hit.y).pan);
  } else {
    world.feed(p.x, p.y);
    effects.push({x: p.x, y: p.y, radius: 110, born: performance.now() / 1000, duration: 1.8, hue: 0.17, kind: FX_RIPPLE});
    sound.feed(place(p.x, p.y).pan);
  }
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (phase === 'deep') setZoom(userZoom * Math.exp(-e.deltaY * 0.0015));
}, {passive: false});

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
  sound.setFocus(following);
};

$('i-close').addEventListener('click', () => select(null));
$('i-follow').addEventListener('click', () => setFollow(!following));
$('i-feed').addEventListener('click', () => {
  if (!selected) return;
  const a = selected.angle;
  const x = selected.x + Math.cos(a) * 60, y = selected.y + Math.sin(a) * 60;
  world.feed(x, y, 25);
  effects.push({x, y, radius: 80, born: performance.now() / 1000, duration: 1.5, hue: 0.17, kind: FX_RIPPLE});
  sound.feed(place(x, y).pan);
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
const syncSoundButton = () => {
  $('b-sound').setAttribute('aria-pressed', String(sound.enabled));
  $('b-sound').setAttribute('aria-label', sound.enabled ? 'Sound off' : 'Sound on');
};
$('b-sound').addEventListener('click', async () => {
  try {
    if (sound.enabled) sound.stop();
    else await sound.start();
  } catch {
    /* audio refused: leave it off */
  }
  syncSoundButton();
});
window.addEventListener('keydown', (e) => {
  if (e.key === ' ' && (e.target as HTMLElement).tagName !== 'BUTTON') setPaused(!paused);
  if (e.key === 'Escape') select(null);
});

const restart = (mode: 'evolved' | 'random') => {
  world = makeWorld(mode);
  effects = [];
  renderer.bodies.clear();
  select(null);
  $('guide').hidden = true;
  cam.x = roam.x = world.width / 2;
  cam.y = roam.y = world.height / 2;
  caption(mode === 'evolved' ? 'A new sea, seeded with evolved lineages' : 'A new sea of random brains. Give it a few minutes at 12×', true);
};
document.querySelectorAll<HTMLButtonElement>('[data-restart]').forEach((b) =>
  b.addEventListener('click', () => restart(b.dataset.restart as 'evolved' | 'random')),
);

// ───────────────────────── the descent ─────────────────────────
document.querySelectorAll<HTMLButtonElement>('[data-start]').forEach((b) =>
  b.addEventListener('click', async () => {
    if (phase !== 'surface') return;
    if (b.dataset.start === 'random') {
      world = makeWorld('random');
      renderer.bodies.clear();
    }
    phase = 'descending';
    descentStart = performance.now() / 1000;
    $('intro').classList.add('leaving');
    setTimeout(() => ($('intro').hidden = true), 1400);
    try {
      await sound.start();
      sound.descend(reducedMotion ? 1 : DESCENT);
    } catch {
      /* no audio */
    }
    syncSoundButton();
  }),
);
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Depth, snow movement and light of life for this moment of the dive. */
const dive = (now: number, dt: number) => {
  if (phase === 'surface') return {depth: 0, life: 0};
  const k = phase === 'deep' ? 1 : Math.min(1, (now - descentStart) / (reducedMotion ? 1 : DESCENT));
  if (phase === 'descending') {
    rise += Math.sin(Math.PI * k) * 420 * dt;
    const meters = Math.round(ease(k) * 3200);
    $('depth').textContent = `${meters.toLocaleString('en')} m`;
    $('depth').classList.toggle('on', k > 0.04 && k < 0.94);
    if (k >= 1) {
      phase = 'deep';
      document.body.classList.add('deep');
      wake();
      caption('Tap the water to feed. Tap a creature to meet it. Pinch or scroll to zoom.');
    }
  }
  return {depth: ease(k), life: smooth(0.35, 0.95, k)};
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) sound.suspend();
  else if (sound.enabled) void sound.resume();
  last = performance.now() / 1000;
});

// ───────────────────────── loop ─────────────────────────
let uiClock = 0;
let guideClock = 0;
const frame = (ms: number) => {
  const now = ms / 1000;
  const dt = Math.min(now - last, 0.25);
  last = now;
  adaptResolution(dt, now);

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
    caption(selected.children ? `It died, leaving ${selected.children} ${selected.children === 1 ? 'child' : 'children'}` : 'It died', true);
    select(null);
  }
  updateCamera(dt, now);
  const d = dive(now, dt);
  sound.setSpeed(speed);
  renderer.render(world, {
    alpha: paused ? 1 : Math.min(1, acc / DT),
    cam, time: now, dt: paused ? 0 : dt, selectedId: selected?.id ?? -1, effects,
    depth: d.depth, rise, life: d.life,
    fade: smooth(0, 1.6, now - bootAt),
  });
  effects = effects.filter((e) => now - e.born < e.duration);

  showCaptions(now);
  const panelOpen = !$('inspector').hidden || !$('guide').hidden;
  if (phase === 'deep' && !panelOpen && now - lastInput > IDLE_AFTER) document.body.classList.add('idle');

  uiClock += dt;
  if (uiClock > 0.12) {
    uiClock = 0;
    const living = [...world.species.values()].filter((s) => s.count > 0).length;
    $('s-alive').textContent = String(world.creatures.length);
    $('s-species').textContent = String(living);
    $('s-gen').textContent = String(world.stats.maxGeneration);
    $('s-hunters').textContent = String(world.creatures.filter((c) => c.genome.diet >= 0.45).length);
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
(window as unknown as {lumen: object}).lumen = {
  get world() { return world; },
  get phase() { return phase; },
  get scale() { return renderScale; },
  select, restart, sound,
};

import {HID, IN, INPUTS, OUT, OUTPUTS, w1, w2} from '../sim/brain';
import {LIMITS} from '../sim/genome';
import type {Creature, World} from '../sim/world';
import {glowCss} from '../render/palette';
import {$, esc, fitCanvas, fmtAge} from './util';

const MINT = [89, 255, 208];
const CORAL = [255, 122, 107];

/** Draws a creature's neural network with live activations flowing through it. */
export const drawBrain = (canvas: HTMLCanvasElement, c: Creature) => {
  const {ctx, w, h} = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  const g = c.genome.brain;
  const labelW = Math.min(96, w * 0.28);
  const outLabelW = Math.min(82, w * 0.24);
  const x0 = labelW + 8, x1 = w / 2, x2 = w - outLabelW - 8;
  const yIn = (i: number) => 8 + (i + 0.5) * ((h - 16) / IN);
  const yHid = (i: number) => 8 + (i + 0.5) * ((h - 16) / HID);
  const yOut = (i: number) => 8 + (i + 0.5) * ((h - 16) / OUT);
  const rgba = (rgb: number[], a: number) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  ctx.lineWidth = 1;
  for (let hd = 0; hd < HID; hd++) {
    for (let i = 0; i < IN; i++) {
      const wt = g[w1(i, hd)];
      const flow = Math.min(1, Math.abs(wt * c.input[i]));
      const a = 0.04 + flow * 0.7;
      ctx.strokeStyle = rgba(wt >= 0 ? MINT : CORAL, a);
      ctx.beginPath();
      ctx.moveTo(x0, yIn(i));
      ctx.lineTo(x1, yHid(hd));
      ctx.stroke();
    }
  }
  for (let o = 0; o < OUT; o++) {
    for (let hd = 0; hd < HID; hd++) {
      const wt = g[w2(hd, o)];
      const flow = Math.min(1, Math.abs(wt * c.hidden[hd]));
      ctx.strokeStyle = rgba(wt >= 0 ? MINT : CORAL, 0.05 + flow * 0.75);
      ctx.lineWidth = 1 + flow * 1.5;
      ctx.beginPath();
      ctx.moveTo(x1, yHid(hd));
      ctx.lineTo(x2, yOut(o));
      ctx.stroke();
    }
  }
  const node = (x: number, y: number, v: number, r: number) => {
    const a = Math.min(1, Math.abs(v));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(12,30,36,1)`;
    ctx.fill();
    ctx.fillStyle = rgba(v >= 0 ? MINT : CORAL, 0.15 + a * 0.85);
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,243,240,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  ctx.font = '13px "Instrument Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < IN; i++) {
    node(x0, yIn(i), c.input[i], 4);
    ctx.textAlign = 'right';
    ctx.fillStyle = Math.abs(c.input[i]) > 0.05 ? '#e6f3f0' : 'rgba(142,174,176,0.7)';
    ctx.fillText(INPUTS[i], x0 - 9, yIn(i));
  }
  for (let hd = 0; hd < HID; hd++) node(x1, yHid(hd), c.hidden[hd], 6);
  for (let o = 0; o < OUT; o++) {
    node(x2, yOut(o), c.output[o], 7);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e6f3f0';
    ctx.fillText(OUTPUTS[o], x2 + 12, yOut(o) - 7);
    // A small gauge of the decision's current value.
    const gx = x2 + 12, gw = outLabelW - 8;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(gx, yOut(o) + 5, gw, 3);
    ctx.fillStyle = rgba(c.output[o] >= 0 ? MINT : CORAL, 0.9);
    const v = c.output[o];
    ctx.fillRect(gx + gw / 2 + Math.min(0, v * gw / 2), yOut(o) + 5, Math.abs(v) * gw / 2, 3);
  }
};

const trait = (label: string, value: number, [a, b]: readonly [number, number], shown: string, cls = '') => {
  const pct = ((value - a) / (b - a)) * 100;
  const inner = cls === 'diet' ? `<span class="pin" style="left:${pct}%"></span>` : `<span class="fill" style="width:${pct}%"></span>`;
  return `<div class="trait ${cls}"><span>${label}</span><span class="track">${inner}</span><output>${shown}</output></div>`;
};

export const describeDiet = (d: number) => (d < 0.3 ? 'Grazer' : d < 0.45 ? 'Omnivore' : 'Hunter');

export const updateInspector = (world: World, c: Creature) => {
  const sp = world.species.get(c.speciesId);
  const parent = sp?.parentSpecies ? world.species.get(sp.parentSpecies) : undefined;
  $('i-species').innerHTML = esc(sp?.name ?? 'Unknown');
  $('i-species').style.color = glowCss(c.genome.hue);
  $('i-sub').textContent =
    `${describeDiet(c.genome.diet)}, generation ${c.generation}` + (parent ? `, a branch of ${parent.name}` : '');
  $('i-energy').style.width = `${Math.round((c.energy / c.maxEnergy) * 100)}%`;
  const g = c.genome;
  $('i-traits').innerHTML = [
    trait('Size', g.size, LIMITS.size, g.size.toFixed(1)),
    trait('Sight', g.sense, LIMITS.sense, `${Math.round(g.sense)}`),
    trait('Diet', g.diet, LIMITS.diet, describeDiet(g.diet), 'diet'),
    trait('Splits at', g.fertility, LIMITS.fertility, `${Math.round(g.fertility * 100)}%`),
    trait('Mutation', g.mutation, LIMITS.mutation, `${(g.mutation * 100).toFixed(1)}%`),
  ].join('');
  $('i-life').innerHTML = [
    ['age', fmtAge(c.age)],
    ['plankton eaten', c.eaten],
    ['creatures eaten', c.kills],
    ['children', c.children],
    ['energy', `${Math.round((c.energy / c.maxEnergy) * 100)}%`],
    ['lifespan', fmtAge(c.lifespan)],
  ]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('');
  drawBrain($('i-brain') as HTMLCanvasElement, c);
};

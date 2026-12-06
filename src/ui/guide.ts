import type {World} from '../sim/world';
import {describeDiet} from './inspector';
import {glowCss} from '../render/palette';
import {$, esc, fitCanvas, fmtAge} from './util';

/** Stacked area chart of each species' population over the last ten minutes. */
export const drawChart = (canvas: HTMLCanvasElement, world: World) => {
  const {ctx, w, h} = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  const hist = world.history;
  if (hist.length < 2) {
    ctx.fillStyle = '#8eaeb0';
    ctx.font = '14px "Instrument Sans", system-ui';
    ctx.fillText('The record starts in a few seconds…', 0, h / 2);
    return;
  }
  const max = Math.max(...hist.map((s) => s.total), 10);
  // Order species by how long they've been around so the bands stay stable.
  const ids = [...new Set(hist.flatMap((s) => [...s.bySpecies.keys()]))].sort((a, b) => a - b);
  const pad = 22;
  const X = (i: number) => (i / (hist.length - 1)) * w;
  const Y = (v: number) => h - pad - (v / max) * (h - pad - 6);
  const base = new Float32Array(hist.length);
  for (const id of ids) {
    const sp = world.species.get(id);
    const top = hist.map((s, i) => base[i] + (s.bySpecies.get(id) ?? 0));
    ctx.beginPath();
    top.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
    for (let i = hist.length - 1; i >= 0; i--) ctx.lineTo(X(i), Y(base[i]));
    ctx.closePath();
    ctx.fillStyle = glowCss(sp?.hue ?? 0, 0.8, 0.8);
    ctx.fill();
    top.forEach((v, i) => (base[i] = v));
  }
  // Axis: elapsed time at the ends, population at the top.
  ctx.fillStyle = '#8eaeb0';
  ctx.font = '13px "Instrument Sans", system-ui';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(fmtAge(hist[0].t), 0, h - 4);
  ctx.textAlign = 'right';
  ctx.fillText(fmtAge(hist[hist.length - 1].t), w, h - 4);
  ctx.textAlign = 'left';
  ctx.fillText(`${max}`, 2, 14);
};

export const updateGuide = (world: World) => {
  drawChart($('g-chart') as HTMLCanvasElement, world);
  const all = [...world.species.values()];
  const living = all.filter((s) => s.count > 0).sort((a, b) => b.count - a.count);
  const gone = all.filter((s) => s.count === 0 && s.extinctAt !== null).sort((a, b) => b.extinctAt! - a.extinctAt!).slice(0, 4);
  $('g-sub').textContent = `${living.length} living species, ${world.stats.speciesEver} ever, after ${fmtAge(world.t)}`;
  const parentName = (id: number) => (id ? world.species.get(id)?.name : undefined);
  $('g-list').innerHTML = [
    ...living.map((s) => {
      const from = parentName(s.parentSpecies);
      return `<li><span class="dot" style="background:${glowCss(s.hue)}"></span><span><i>${esc(s.name)}</i><small>${describeDiet(s.founder.diet)}${from ? `, branched from ${esc(from)}` : ''}</small></span><span class="n">${s.count}</span></li>`;
    }),
    ...gone.map(
      (s) =>
        `<li class="gone"><span class="dot" style="background:${glowCss(s.hue)}"></span><span><i>${esc(s.name)}</i><small>Extinct at ${fmtAge(s.extinctAt!)}, peak ${s.peak}</small></span><span class="n">0</span></li>`,
    ),
  ].join('');
};

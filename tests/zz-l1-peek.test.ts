import {it} from 'vitest';
import {buildLanguage} from '../src/lang/assemble';
import {syllabify} from '../src/lang';
import {distance, skeleton} from '../src/lang/phonology';
import {ROOT_KEYS} from '../src/lang/util';
const stub = (_s: number, c: {roots: number; affixes: number}) => ({roots: Array.from({length: c.roots}, () => ({strokes: []})), affixes: Array.from({length: c.affixes}, () => ({strokes: []}))});
it('sweep', () => {
  const bad: string[] = []; let worst = 0; const t0 = performance.now();
  for (let s = 0; s < 20000; s++) {
    let L; const t = performance.now();
    try { L = buildLanguage(s * 2654435761 >>> 0, undefined, stub); } catch (e) { bad.push(`${s}: ${(e as Error).message}`); continue; }
    worst = Math.max(worst, performance.now() - t);
    const r = ROOT_KEYS.map((k) => L.sound[k]);
    for (const x of r) if (syllabify(x).length > 3) bad.push(`${s} long ${x}`);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (distance(skeleton(r[i]), skeleton(r[j])) < 2) bad.push(`${s} close ${r[i]} ${r[j]}`);
    if (!/^[ie]+$/.test(L.sound['a:small'].normalize('NFD').replace(/[^aeiou]/g, ''))) bad.push(`${s} small ${L.sound['a:small']}`);
  }
  require('fs').writeFileSync('/tmp/claude-0/s/684634251777/scratchpad/l1/sweep.txt', JSON.stringify({bad: bad.slice(0, 30), n: bad.length, worst, mean: (performance.now() - t0) / 20000}, null, 1));
});

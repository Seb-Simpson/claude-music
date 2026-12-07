import {it} from 'vitest';
import {generateLanguage} from '../src/lang';
it('peek', () => {
  const ts: number[] = [];
  for (let s = 0; s < 300; s++) { const t = performance.now(); generateLanguage(s); ts.push(performance.now() - t); }
  ts.sort((a, b) => a - b);
  require('fs').writeFileSync('/tmp/claude-0/s/684634251777/scratchpad/l1/peek.txt', JSON.stringify({mean: ts.reduce((a, b) => a + b) / ts.length, p50: ts[150], p95: ts[285], max: ts[299]}));
});

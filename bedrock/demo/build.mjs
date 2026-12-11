// Builds demo/index.html: a single static page running Bedrock's real analysis + views code in the browser.
// The example trail is a real trace of the offline test site, with its address replaced by a placeholder domain.
import { readFileSync, writeFileSync } from 'node:fs';
import { startFixtures, testFetch } from '../test/fixtures.js';
import { openStore } from '../src/db.js';
import { runTrace } from '../src/trace.js';

const here = (p) => new URL(p, import.meta.url);
const strip = (p) => readFileSync(here(p), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
const fx = await startFixtures();
const store = openStore(':memory:');
const t = await runTrace(store, `${fx.base}/story`, { fetchOptions: { ...testFetch, maxBytes: 100_000 } });
fx.server.close();
const example = JSON.parse(JSON.stringify(t).replaceAll(fx.base, 'https://daily-example.test'));
const snap = (url) => store.getSnapshot(t.result.nodes.find((n) => n.url.endsWith(url)).snapshotId).text;
const sample = {
  item: { title: 'Bridge to close for repairs', date: '2026-03-05', text: snap('/story') },
  sources: [{ title: 'Council report: Bridge repairs', url: 'https://council.example.gov/report', date: '2026-02-20', text: snap('/report') },
    { title: 'Local blog post', url: 'https://blog.example/bridge', date: '2026-03-01', text: snap('/blog') }],
};
const data = JSON.stringify({ example, sample }).replace(/</g, '\\u003c');
const html = readFileSync(here('template.html'), 'utf8')
  .replace('__CSS__', () => readFileSync(here('../static/style.css'), 'utf8'))
  .replace('__DATA__', () => data)
  .replace('__CODE__', () => strip('../src/analyze.js') + '\n' + strip('../src/views.js'));
writeFileSync(here('index.html'), html);
console.log('wrote demo/index.html', html.length, 'bytes');

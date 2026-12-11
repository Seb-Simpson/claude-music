// Writes src/example.json: a real trace of the offline test site, with its address replaced by a placeholder domain.
// Served at /example. Run: node scripts/build-example.mjs
import { writeFileSync } from 'node:fs';
import { startFixtures, testFetch } from '../test/fixtures.js';
import { openStore } from '../src/db.js';
import { runTrace } from '../src/trace.js';

const fx = await startFixtures();
const store = openStore(':memory:');
const t = await runTrace(store, `${fx.base}/story`, { fetchOptions: { ...testFetch, maxBytes: 100_000 }, id: 'example' });
fx.server.close();
const swap = (s) => s.replaceAll(fx.base, 'https://daily-example.test');
const pages = {};
for (const n of t.result.nodes) if (n.snapshotId) pages[n.ref] = JSON.parse(swap(JSON.stringify(store.getSnapshot(n.snapshotId))));
writeFileSync(new URL('../src/example.json', import.meta.url), JSON.stringify({ trace: JSON.parse(swap(JSON.stringify(t))), pages }));
console.log('wrote src/example.json');

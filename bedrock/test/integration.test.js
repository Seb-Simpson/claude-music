import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startFixtures, testFetch } from './fixtures.js';
import { safeFetch } from '../src/fetcher.js';
import { openStore } from '../src/db.js';
import { runTrace } from '../src/trace.js';
import { createApp } from '../src/server.js';

let fx, app, appBase, store;
before(async () => {
  fx = await startFixtures();
  store = openStore(':memory:');
  app = http.createServer(createApp({ store, fetchOptions: { ...testFetch, maxBytes: 100_000 }, limits: { trace: { capacity: 3, perMinute: 1 } } }));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  appBase = `http://127.0.0.1:${app.address().port}`;
});
after(() => { fx.server.close(); app.close(); store.close(); });

test('fetcher re-checks redirects, caps size and skips non-text', async () => {
  await assert.rejects(safeFetch(`${fx.base}/moved`, testFetch), { code: 'blocked_address' });
  await assert.rejects(safeFetch(`${fx.base}/big`, testFetch), { code: 'too_large' });
  const pdf = await safeFetch(`${fx.base}/minutes.pdf`, testFetch);
  assert.equal(pdf.text, undefined);
  const plain = await safeFetch(`${fx.base}/plain`, testFetch);
  assert.match(plain.text, /Plain note/);
  await assert.rejects(safeFetch(`${fx.base}/story`), { code: 'bad_port' }); // default: only ports 80/443
  await assert.rejects(safeFetch(`${fx.base}/story`, { ports: null }), { code: 'blocked_address' }); // default policy blocks loopback
});

test('a trace builds the trail, finds evidence and flags the earlier copy', async () => {
  const t = await runTrace(store, `${fx.base}/story`, { fetchOptions: { ...testFetch, maxBytes: 100_000 } });
  const r = t.result;
  const by = (p) => r.nodes.find((n) => n.url.endsWith(p));
  assert.equal(by('/story').status, 'ok');
  assert.equal(by('/report').sourceType, 'primary');
  assert.equal(by('/minutes.pdf').status, 'not_text');
  assert.equal(by('/moved').status, 'failed');
  assert.equal(by('/blog').relation, 'copy');
  assert.equal(r.earlierCopy, by('/blog').ref);
  assert.equal(r.oldest, by('/report').ref);
  const quote = r.claims.find((c) => c.quotes.length);
  assert.equal(quote.status, 'found');
  assert.match(quote.evidence.url, /\/report$/);
  const drivers = r.claims.find((c) => /300 drivers/.test(c.text));
  assert.equal(drivers.status, 'echoed'); // only the copied blog repeats it: an echo, not evidence
  assert.ok(by('/story').sha256.match(/^[0-9a-f]{64}$/));
  assert.ok(store.getTrace(t.id));
  assert.equal(store.getTrace(t.id, new Date(Date.now() + 31 * 86_400_000)), undefined); // expires
});

const post = (path, body, headers = {}) => fetch(appBase + path, { method: 'POST', redirect: 'manual', body: new URLSearchParams(body), headers });

test('web flow: trace, view, JSON, escaping and security headers', async () => {
  const r = await post('/trace', { url: `${fx.base}/story` });
  assert.equal(r.status, 303);
  const loc = r.headers.get('location');
  const pageRes = await fetch(appBase + loc);
  const html = await pageRes.text();
  assert.equal(pageRes.status, 200);
  assert.match(pageRes.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(pageRes.headers.get('x-content-type-options'), 'nosniff');
  assert.match(html, /Found in a cited source/);
  assert.match(html, /An earlier copy exists/);
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /Local blog &lt;script&gt;/);
  const api = await (await fetch(appBase + loc.replace('/trace/', '/api/trace/'))).json();
  assert.equal(api.result.nodes[0].ref, 0);
});

test('same-origin browser posts with Origin: null are accepted', async () => {
  const r = await post('/search', { text: 'nothing like this has been saved anywhere' }, { origin: 'null', 'sec-fetch-site': 'same-origin' });
  assert.equal(r.status, 200);
});

test('text search finds saved pages and does not store the text', async () => {
  const r = await post('/search', { text: 'Officials say 300 drivers use the bridge every single day' });
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(html, /Found in 2 saved pages/);
  assert.match(html, /Your text was not stored/);
});

test('rejects bad input, cross-site posts, unknown trails and floods', async () => {
  assert.equal((await post('/trace', { url: 'file:///etc/passwd' })).status, 400);
  assert.equal((await post('/trace', { url: 'https://example.com' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/trace', { url: 'https://example.com' }, { 'sec-fetch-site': 'cross-site', origin: 'null' })).status, 403);
  assert.equal((await fetch(appBase + '/trace/doesnotexist1')).status, 404);
  let limited = false;
  for (let i = 0; i < 5; i++) if ((await post('/trace', { url: 'http://localhost/' })).status === 429) limited = true;
  assert.ok(limited);
});

test('behind a proxy, spoofed X-Forwarded-For entries cannot dodge the rate limit', async () => {
  const s2 = openStore(':memory:');
  const srv = http.createServer(createApp({ store: s2, trustProxy: true, limits: { trace: { capacity: 1, perMinute: 1 } } }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const go = (spoof) => fetch(`http://127.0.0.1:${srv.address().port}/trace`, { method: 'POST', body: new URLSearchParams({ url: 'file:///x' }),
    headers: { 'x-forwarded-for': `${spoof}, 203.0.113.9` } });
  assert.equal((await go('1.1.1.1')).status, 400);
  assert.equal((await go('2.2.2.2')).status, 429);
  srv.close(); s2.close();
});

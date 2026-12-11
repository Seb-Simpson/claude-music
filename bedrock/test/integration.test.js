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
// Checks run in the background: follow the progress page until the finished trail is served.
async function waitTrail(loc) {
  for (let i = 0; i < 100; i++) {
    const res = await fetch(appBase + loc);
    const html = await res.text();
    if (!/Checking the sources/.test(html)) return { res, html };
    assert.match(html, /http-equiv="refresh"/);
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('trail never finished');
}

test('web flow: trace, view, JSON, escaping and security headers', async () => {
  const r = await post('/check', { q: `Look at this ${fx.base}/story !` });
  assert.equal(r.status, 303);
  const loc = r.headers.get('location');
  const { res: pageRes, html } = await waitTrail(loc);
  assert.equal(pageRes.status, 200);
  const csp = pageRes.headers.get('content-security-policy');
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'/);
  assert.equal(pageRes.headers.get('x-content-type-options'), 'nosniff');
  assert.match(html, /We checked 3 claims\. 2 are in a cited source\./);
  assert.match(html, /Found in a cited source/);
  assert.match(html, /Only repeated in a copy/);
  assert.match(html, /An earlier copy exists/);
  assert.match(html, /og:title" content="2 of 3 claims found in a cited source"/);
  assert.equal((html.match(/<script/gi) || []).length, 1); // only the same-origin share script, never inline
  assert.match(html, /<script src="\/static\/share\.js" defer><\/script>/);
  assert.match(html, /Local blog &lt;script&gt;/);
  assert.doesNotMatch(html, /\b(verified|debunked|fake|score)\b/i);
  const id = loc.split('/').pop();
  assert.match(html, new RegExp(`/trace/${id}/bridge-to-close-for-repairs`));
  assert.equal((await fetch(`${appBase}/trace/${id}/bridge-to-close-for-repairs`)).status, 200);
  const saved = await fetch(`${appBase}/trace/${id}/page/1`);
  assert.match(await saved.text(), /We will close the bridge for six weeks/);
  const api = await (await fetch(`${appBase}/api/trace/${id}`)).json();
  assert.equal(api.result.nodes[0].ref, 0);
});

test('same-origin browser posts with Origin: null are accepted', async () => {
  const r = await post('/search', { text: 'nothing like this has been saved anywhere' }, { origin: 'null', 'sec-fetch-site': 'same-origin' });
  assert.equal(r.status, 200);
});

test('pages, example, assets and manifest are served', async () => {
  const home = await (await fetch(`${appBase}/?u=https%3A%2F%2Fnews.example%2Fa`)).text();
  assert.match(home, /See what a story stands on\./);
  assert.match(home, />https:\/\/news\.example\/a<\/textarea>/);
  assert.doesNotMatch(home, /autofocus/);
  const ex = await (await fetch(`${appBase}/example`)).text();
  assert.match(ex, /This is an example trail/);
  assert.equal((await fetch(`${appBase}/example/page/1`)).status, 200);
  const font = await fetch(`${appBase}/static/fonts/AtkinsonHyperlegibleNext-Regular.woff2`);
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  const mf = await (await fetch(`${appBase}/manifest.webmanifest`)).json();
  assert.equal(mf.share_target.params.url, 'u');
  assert.equal((await fetch(`${appBase}/static/../src/server.js`)).status, 404);
});

test('text search finds saved pages and does not store the text', async () => {
  const r = await post('/check', { q: 'Officials say 300 drivers use the bridge every single day' });
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(html, /Where this text appears/);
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

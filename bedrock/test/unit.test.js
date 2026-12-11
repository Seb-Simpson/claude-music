import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublicIp } from '../src/netguard.js';
import { checkUrl, FETCH_DEFAULTS } from '../src/fetcher.js';
import { extract, decodeEntities } from '../src/extract.js';
import { extractClaims, verifyClaim, sourceType, copyShare } from '../src/analyze.js';
import { h, raw } from '../src/views.js';

test('netguard refuses private, loopback, link-local and mapped addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0',
    '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '64:ff9b::a00:1', '2002:7f00:1::', 'ff02::1', 'not-an-ip']) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '::ffff:8.8.8.8']) assert.equal(isPublicIp(ip), true, ip);
});

test('checkUrl refuses dangerous inputs', () => {
  const codes = (u) => { try { checkUrl(u, FETCH_DEFAULTS); return 'ok'; } catch (e) { return e.code; } };
  assert.equal(codes('file:///etc/passwd'), 'bad_scheme');
  assert.equal(codes('javascript:alert(1)'), 'bad_scheme');
  assert.equal(codes('http://user:pw@example.com/'), 'credentials');
  assert.equal(codes('http://169.254.169.254/latest/meta-data'), 'blocked_address');
  assert.equal(codes('http://[::1]/'), 'blocked_address');
  assert.equal(codes('http://intranet/'), 'blocked_address');
  assert.equal(codes('http://example.com:6379/'), 'bad_port');
  assert.equal(codes('not a url'), 'bad_url');
  assert.equal(codes('https://example.com/story#frag'), 'ok');
});

test('extract reads title, date, site, text and links but drops scripts and navigation', () => {
  const x = extract(`<html><head><title>T &amp; Co</title><meta property="article:published_time" content="2025-01-02T03:04:05Z">
    <meta property="og:site_name" content="Site"></head><body><nav><a href="/menu">Menu</a></nav><script>evil()</script>
    <article><p>Hello &ldquo;world&rdquo; &#x2014; ok.</p><a href="/src">source</a><a href="javascript:x">bad</a></article></body></html>`, 'https://ex.com/a');
  assert.equal(x.title, 'T & Co');
  assert.equal(x.siteName, 'Site');
  assert.equal(x.publishedAt, '2025-01-02T03:04:05.000Z');
  assert.match(x.text, /Hello “world” — ok\./);
  assert.doesNotMatch(x.text, /evil|Menu/);
  assert.deepEqual(x.links.map((l) => l.url), ['https://ex.com/src']);
  assert.equal(decodeEntities('&#0;&#xD800;&bogus;'), '&bogus;');
});

test('claims are only marked found when a source contains them', () => {
  const claims = extractClaims('“We will close the bridge for six weeks,” said the mayor on Tuesday night.\nIt will cost 4.2 million pounds says the council report today.\nAbout 300 drivers use it daily according to officials here.');
  assert.equal(claims.length, 3);
  const src = [{ ref: 1, url: 'https://x.gov/r', title: 'R', text: 'Mayor: “We will close the bridge for six weeks.”\nRepairs cost 4.2 million pounds according to the council report.' }];
  const [q, n, u] = claims.map((c) => verifyClaim(c, src));
  assert.equal(q.status, 'found'); assert.equal(q.method, 'exact quote');
  assert.equal(n.status, 'found'); assert.equal(n.method, 'same number and wording');
  assert.equal(u.status, 'not_found');
});

test('source typing and copy detection', () => {
  assert.equal(sourceType('https://www.cdc.gov/x'), 'primary');
  assert.equal(sourceType('https://news.example/x.pdf'), 'primary');
  assert.equal(sourceType('https://news.example/x', 'the full court ruling'), 'primary');
  assert.equal(sourceType('https://news.example/x', 'our earlier story'), 'secondary');
  const a = 'This is a reasonably long first sentence that appears in both of these texts here.\nAnd this is a second long sentence that also appears in both of the texts here.';
  assert.equal(copyShare(a, a), 1);
  assert.equal(copyShare(a, 'unrelated'), 0);
});

test('templates escape everything not explicitly raw', () => {
  assert.equal(h`<p>${'<script>"x"</script>'}</p>`[Object.getOwnPropertySymbols(raw(''))[0]], '<p>&lt;script&gt;&quot;x&quot;&lt;/script&gt;</p>');
});

test('pickUrl checks a link anywhere in the input, else a bare domain, else searches the text', async () => {
  const { pickUrl } = await import('../src/server.js');
  assert.equal(pickUrl('Read this! https://news.example/a/b?c=1).'), 'https://news.example/a/b?c=1');
  assert.equal(pickUrl('news.example/story'), 'https://news.example/story');
  assert.equal(pickUrl('The mayor said the bridge will close.'), null);
});

test('progress page refreshes, marks only new lines and never loops', async () => {
  const { progress } = await import('../src/views.js');
  const html = progress('abcdefgh12', { done: 1, fetched: 3, queued: 2, saved: 3, latest: 'Council report', started: Date.now() - 13_000 }, 0);
  assert.match(html, /http-equiv="refresh" content="3;url=\/trace\/abcdefgh12\?s=1"/);
  assert.match(html, /Following its links<\/b> \(2 of 4\)/);
  assert.match(html, /Found: Council report/);
  assert.match(html, /Slow sites take longer/);
  assert.equal((html.match(/class="done new"/g) || []).length, 1);
  assert.equal((progress('abcdefgh12', { done: 1, fetched: 1, queued: 0, started: Date.now() }, 1).match(/ new"/g) || []).length, 0);
});

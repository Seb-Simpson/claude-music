// HTTP server: works without client-side JavaScript, strict security headers, small bodies, per-IP rate limits.
import http from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { openStore } from './db.js';
import { runTrace } from './trace.js';
import { FETCH_DEFAULTS, checkUrl } from './fetcher.js';
import * as v from './views.js';

const TYPES = { css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
const STATIC = new Map();
for (const dir of ['', 'fonts/']) {
  for (const f of readdirSync(new URL(`../static/${dir}`, import.meta.url), { withFileTypes: true })) {
    const ext = f.name.split('.').pop();
    if (f.isFile() && TYPES[ext]) STATIC.set(`/static/${dir}${f.name}`, { body: readFileSync(new URL(`../static/${dir}${f.name}`, import.meta.url)), type: TYPES[ext] });
  }
}
const MANIFEST = JSON.stringify({
  name: 'Bedrock', short_name: 'Bedrock', description: 'See what a story stands on.', start_url: '/', display: 'standalone',
  background_color: '#FAFAF7', theme_color: '#0B3C6F',
  icons: [{ src: '/static/logo.svg', sizes: 'any', type: 'image/svg+xml' }, { src: '/static/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/static/icon-512.png', sizes: '512x512', type: 'image/png' }],
  share_target: { action: '/', method: 'GET', params: { title: 'title', text: 'q', url: 'u' } },
});
const EXAMPLE_FILE = new URL('./example.json', import.meta.url);
const EXAMPLE = existsSync(EXAMPLE_FILE) ? JSON.parse(readFileSync(EXAMPLE_FILE, 'utf8')) : null;

// A link anywhere in the input is checked; otherwise a bare domain is; otherwise the text is searched.
export function pickUrl(q) {
  const m = /https?:\/\/[^\s<>"']+/i.exec(q);
  if (m) return m[0].replace(/[).,!?;:'"]+$/, '');
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q)) return `https://${q}`;
  return null;
}

const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
};

export function rateLimiter({ capacity = 5, perMinute = 5 } = {}) {
  const buckets = new Map();
  return (key, now = Date.now()) => {
    if (buckets.size > 50_000) buckets.clear();
    const b = buckets.get(key) || { tokens: capacity, at: now };
    b.tokens = Math.min(capacity, b.tokens + ((now - b.at) / 60_000) * perMinute);
    b.at = now;
    const ok = b.tokens >= 1;
    if (ok) b.tokens -= 1;
    buckets.set(key, b);
    return ok;
  };
}

function readForm(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    if (!/^application\/x-www-form-urlencoded\b/i.test(req.headers['content-type'] || '')) return reject(Object.assign(new Error('Unsupported form'), { status: 415 }));
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

export function createApp({ store, fetchOptions = FETCH_DEFAULTS, traceOptions = {}, limits = {}, trustProxy = false, publicUrl = '', maxJobs = 30 } = {}) {
  const traceLimit = rateLimiter(limits.trace || { capacity: 5, perMinute: 5 });
  const searchLimit = rateLimiter(limits.search || { capacity: 20, perMinute: 20 });
  // Behind a trusted proxy use the right-most X-Forwarded-For entry: the one the proxy added. Left entries are client-controlled.
  const clientKey = (req) => (trustProxy && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',').pop().trim() : req.socket.remoteAddress) || 'unknown';

  const send = (res, status, body, type = 'text/html; charset=utf-8', extra = {}) => {
    res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': type, 'cache-control': 'no-store', ...extra });
    res.end(body);
  };

  const originOf = (req) => {
    if (publicUrl) return publicUrl.replace(/\/$/, '');
    const host = String(req.headers.host || '');
    if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return '';
    const https = trustProxy && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    return `${https ? 'https' : 'http'}://${host}`;
  };

  // Checks run in the background; the browser is sent to /trace/:id, which shows progress until the trail is saved.
  const jobs = new Map();
  const startCheck = (req, res, input, echo = input) => {
    if (!traceLimit(clientKey(req))) return send(res, 429, v.home('You have started several checks in a short time. Please wait a minute.', echo), undefined, { 'retry-after': '60' });
    try { checkUrl(input, { ...FETCH_DEFAULTS, ...fetchOptions }); } catch (e) {
      if (e.code) return send(res, 400, v.home(e.message, echo));
      throw e;
    }
    const now = Date.now();
    for (const [k, j] of jobs) if (j.error && now - j.started > 600_000) jobs.delete(k);
    if ([...jobs.values()].filter((j) => !j.error).length >= maxJobs) return send(res, 503, v.home('Bedrock is busy. Please try again in a minute.', echo), undefined, { 'retry-after': '30' });
    const id = randomBytes(9).toString('base64url');
    const job = { done: 0, fetched: 0, queued: 1, saved: 0, latest: null, started: now };
    jobs.set(id, job);
    runTrace(store, input, { fetchOptions, ...traceOptions, id, onProgress: (p) => {
      if (p.phase === 'checking') job.done = 3;
      else Object.assign(job, { done: p.fetched > 0 ? 1 : 0, fetched: p.fetched, queued: p.queued, saved: p.saved || 0, latest: p.latest || job.latest });
    } }).then(() => jobs.delete(id), (e) => { console.error('check failed', e.message); job.error = true; });
    res.writeHead(303, { ...SECURITY_HEADERS, location: `/trace/${id}` });
    return res.end();
  };
  const runSearch = (req, res, text) => {
    if (!searchLimit(clientKey(req))) return send(res, 429, v.errorPage('Too many searches. Please wait a minute.'), undefined, { 'retry-after': '60' });
    if (text.length < 12) return send(res, 400, v.home('Paste a link, or at least a few words of a message.', text));
    const longest = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).sort((a, b) => b.length - a.length).slice(0, 3);
    const results = new Map();
    for (const s of longest) for (const r of store.searchText(s)) results.set(r.id, r);
    const sorted = [...results.values()].sort((a, b) => (a.published_at || '9').localeCompare(b.published_at || '9'));
    return send(res, 200, v.search(text, sorted));
  };

  return async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const path = url.pathname;
    try {
      if (req.method === 'POST') {
        // Cross-site form posts are refused. Browsers send Sec-Fetch-Site; older ones fall back to Origin.
        const site = req.headers['sec-fetch-site'];
        const origin = req.headers.origin;
        const crossSite = site ? !['same-origin', 'none'].includes(site)
          : Boolean(origin && origin !== 'null' && new URL(origin).host !== req.headers.host);
        if (crossSite) return send(res, 403, v.errorPage('Cross-site form posts are not accepted.'));
      }
      if (req.method === 'GET' && path === '/') {
        const prefill = (url.searchParams.get('u') || url.searchParams.get('q') || '').slice(0, 4000);
        return send(res, 200, v.home(null, prefill, originOf(req)));
      }
      if (req.method === 'GET' && path === '/method') return send(res, 200, v.method(originOf(req)));
      if (req.method === 'GET' && STATIC.has(path)) {
        const f = STATIC.get(path);
        return send(res, 200, f.body, f.type, { 'cache-control': `public, max-age=${path.startsWith('/static/fonts/') ? 31536000 : 3600}` });
      }
      if (req.method === 'GET' && path === '/manifest.webmanifest') return send(res, 200, MANIFEST, 'application/manifest+json', { 'cache-control': 'public, max-age=3600' });
      if (req.method === 'GET' && path === '/favicon.ico') return send(res, 200, STATIC.get('/static/favicon-32.png')?.body || '', 'image/png', { 'cache-control': 'public, max-age=86400' });
      if (req.method === 'GET' && path === '/healthz') return send(res, 200, 'ok', 'text/plain');

      let m;
      if (req.method === 'GET' && EXAMPLE && path === '/example') return send(res, 200, v.trace(EXAMPLE.trace, { origin: originOf(req), example: true }));
      if (req.method === 'GET' && (m = /^\/(?:trace\/([A-Za-z0-9_-]{8,32})|(example))\/page\/(\d{1,3})$/.exec(path))) {
        const back = m[2] ? '/example' : `/trace/${m[1]}`;
        const t = m[2] ? EXAMPLE?.trace : store.getTrace(m[1]);
        const node = t && t.result.nodes.find((n) => n.ref === Number(m[3]) && n.snapshotId);
        const snap = node && (m[2] ? EXAMPLE.pages[node.ref] : store.getSnapshot(node.snapshotId));
        return snap ? send(res, 200, v.savedPage(snap, back)) : send(res, 404, v.notFound());
      }
      if (req.method === 'GET' && (m = /^\/api\/trace\/([A-Za-z0-9_-]{8,32})$/.exec(path))) {
        const t = store.getTrace(m[1]);
        return t ? send(res, 200, JSON.stringify(t), 'application/json') : send(res, 404, '{"error":"not_found"}', 'application/json');
      }
      if (req.method === 'GET' && (m = /^\/trace\/([A-Za-z0-9_-]{8,32})(?:\/[a-z0-9-]{0,80})?$/.exec(path))) {
        const t = store.getTrace(m[1]);
        if (t) return send(res, 200, v.trace(t, { origin: originOf(req) }));
        const job = jobs.get(m[1]);
        if (job && job.error) return send(res, 500, v.errorPage('The check stopped before it finished. Please try again.'));
        if (job) return send(res, 200, v.progress(m[1], job, Math.min(4, Number(url.searchParams.get('s')) || 0)));
        return send(res, 404, v.notFound());
      }
      if (req.method === 'POST' && path === '/check') {
        const form = await readForm(req);
        const q = (form.get('q') || '').trim().slice(0, 4000);
        const link = pickUrl(q);
        return link ? startCheck(req, res, link.slice(0, 2000), q) : runSearch(req, res, q);
      }
      if (req.method === 'POST' && path === '/trace') {
        const form = await readForm(req);
        return startCheck(req, res, (form.get('url') || '').trim().slice(0, 2000));
      }
      if (req.method === 'POST' && path === '/search') {
        const form = await readForm(req);
        return runSearch(req, res, (form.get('text') || '').trim().slice(0, 4000));
      }
      return send(res, 404, v.errorPage('Page not found.'));
    } catch (e) {
      if (e.status) return send(res, e.status, v.errorPage('That request could not be processed.'));
      console.error('request failed', path, e.message);
      return send(res, 500, v.errorPage('Something broke on our side. Please try again.'));
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const store = openStore(process.env.BEDROCK_DB || 'data/bedrock.db');
  const purge = () => { const r = store.purgeExpired(); if (r.traces) console.log(`purged ${r.traces} expired traces`); };
  purge();
  setInterval(purge, 3_600_000).unref();
  const server = http.createServer({ requestTimeout: 60_000, headersTimeout: 10_000 }, createApp({ store, trustProxy: process.env.TRUST_PROXY === '1', publicUrl: process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '' }));
  const port = Number(process.env.PORT || 3000);
  server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Bedrock listening on http://${process.env.HOST || '127.0.0.1'}:${port}`));
}

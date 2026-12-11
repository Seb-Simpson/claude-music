// HTTP server: no client-side JavaScript, strict security headers, small bodies, per-IP rate limits.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openStore } from './db.js';
import { runTrace } from './trace.js';
import { FETCH_DEFAULTS } from './fetcher.js';
import * as v from './views.js';

const CSS = readFileSync(new URL('../static/style.css', import.meta.url));
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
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

export function createApp({ store, fetchOptions = FETCH_DEFAULTS, traceOptions = {}, limits = {}, trustProxy = false } = {}) {
  const traceLimit = rateLimiter(limits.trace || { capacity: 5, perMinute: 5 });
  const searchLimit = rateLimiter(limits.search || { capacity: 20, perMinute: 20 });
  // Behind a trusted proxy use the right-most X-Forwarded-For entry: the one the proxy added. Left entries are client-controlled.
  const clientKey = (req) => (trustProxy && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',').pop().trim() : req.socket.remoteAddress) || 'unknown';

  const send = (res, status, body, type = 'text/html; charset=utf-8', extra = {}) => {
    res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': type, 'cache-control': 'no-store', ...extra });
    res.end(body);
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
      if (req.method === 'GET' && path === '/') return send(res, 200, v.home());
      if (req.method === 'GET' && path === '/method') return send(res, 200, v.method(), undefined, { 'cache-control': 'public, max-age=300' });
      if (req.method === 'GET' && path === '/static/style.css') return send(res, 200, CSS, 'text/css; charset=utf-8', { 'cache-control': 'public, max-age=3600' });
      if (req.method === 'GET' && path === '/healthz') return send(res, 200, 'ok', 'text/plain');

      let m;
      if (req.method === 'GET' && (m = /^\/(api\/)?trace\/([A-Za-z0-9_-]{8,32})$/.exec(path))) {
        const t = store.getTrace(m[2]);
        if (!t) return m[1] ? send(res, 404, '{"error":"not_found"}', 'application/json') : send(res, 404, v.notFound());
        return m[1] ? send(res, 200, JSON.stringify(t), 'application/json') : send(res, 200, v.trace(t));
      }
      if (req.method === 'POST' && path === '/trace') {
        if (!traceLimit(clientKey(req))) return send(res, 429, v.home('You have started several traces in a short time. Please wait a minute.'), undefined, { 'retry-after': '60' });
        const form = await readForm(req);
        const input = (form.get('url') || '').trim().slice(0, 2000);
        try {
          const t = await runTrace(store, input, { fetchOptions, ...traceOptions });
          res.writeHead(303, { ...SECURITY_HEADERS, location: `/trace/${t.id}` });
          return res.end();
        } catch (e) {
          if (e.code) return send(res, 400, v.home(e.message));
          throw e;
        }
      }
      if (req.method === 'POST' && path === '/search') {
        if (!searchLimit(clientKey(req))) return send(res, 429, v.errorPage('Too many searches. Please wait a minute.'), undefined, { 'retry-after': '60' });
        const form = await readForm(req);
        const text = (form.get('text') || '').trim().slice(0, 2000);
        if (text.length < 12) return send(res, 400, v.home('Paste at least a few words to search for.'));
        const longest = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).sort((a, b) => b.length - a.length).slice(0, 3);
        const results = new Map();
        for (const s of longest) for (const r of store.searchText(s)) results.set(r.id, r);
        const sorted = [...results.values()].sort((a, b) => (a.published_at || '9').localeCompare(b.published_at || '9'));
        return send(res, 200, v.search(text, sorted));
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
  const server = http.createServer({ requestTimeout: 60_000, headersTimeout: 10_000 }, createApp({ store, trustProxy: process.env.TRUST_PROXY === '1' }));
  const port = Number(process.env.PORT || 3000);
  server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Bedrock listening on http://${process.env.HOST || '127.0.0.1'}:${port}`));
}

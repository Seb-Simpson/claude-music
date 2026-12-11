// SSRF-safe HTTP fetcher. Every hop (including redirects) is re-validated, DNS answers are checked
// and the connection is pinned to the checked address, and time/size are capped.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { isPublicIp } from './netguard.js';

export class FetchError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const FETCH_DEFAULTS = {
  timeoutMs: 10_000,
  maxBytes: 3_000_000,
  maxRedirects: 5,
  ports: [80, 443],          // null = any port (tests only)
  addressPolicy: isPublicIp, // (ip) => boolean
  userAgent: 'BedrockBot/0.1 (provenance tracer)',
};

const TEXTUAL = /^(text\/html|application\/xhtml\+xml|text\/plain)\b/i;

export function checkUrl(raw, opts = FETCH_DEFAULTS) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchError('bad_url', 'That is not a valid web address.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchError('bad_scheme', 'Only http and https links can be traced.');
  if (url.username || url.password) throw new FetchError('credentials', 'Links containing passwords are refused.');
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
  if (opts.ports && !opts.ports.includes(port)) throw new FetchError('bad_port', `Port ${port} is not allowed.`);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && !opts.addressPolicy(host)) throw new FetchError('blocked_address', 'That address is not on the public internet.');
  if (!net.isIP(host) && !host.includes('.') && opts.addressPolicy === isPublicIp) throw new FetchError('blocked_address', 'Single-label hostnames are refused.');
  url.hash = '';
  return url;
}

function guardedLookup(policy) {
  return (hostname, options, cb) => {
    dns.lookup(hostname, { all: true, verbatim: true }, (err, addrs) => {
      if (err) return cb(err);
      if (!addrs.length) return cb(new FetchError('dns', `No address for ${hostname}.`));
      if (addrs.some((a) => !policy(a.address))) return cb(new FetchError('blocked_address', `${hostname} resolves to a non-public address.`));
      if (options && options.all) return cb(null, addrs);
      cb(null, addrs[0].address, addrs[0].family);
    });
  };
}

function charsetOf(contentType) {
  const m = /charset=["']?([\w-]+)/i.exec(contentType || '');
  try {
    return new TextDecoder(m ? m[1] : 'utf-8');
  } catch {
    return new TextDecoder('utf-8');
  }
}

function requestOnce(url, o) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    let settled = false;
    const done = (fn, v) => { if (!settled) { settled = true; clearTimeout(timer); fn(v); } };
    const req = mod.request(url, {
      method: 'GET',
      agent: false,
      lookup: guardedLookup(o.addressPolicy),
      headers: {
        'user-agent': o.userAgent,
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1',
        'accept-encoding': 'identity',
      },
    }, (res) => {
      const status = res.statusCode || 0;
      const contentType = String(res.headers['content-type'] || '');
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        return done(resolve, { status, redirect: new URL(res.headers.location, url).href });
      }
      if (!TEXTUAL.test(contentType) || status >= 400) {
        res.destroy();
        return done(resolve, { status, contentType, body: null });
      }
      const declared = Number(res.headers['content-length'] || 0);
      if (declared > o.maxBytes) {
        res.destroy();
        return done(reject, new FetchError('too_large', 'The page is too large to snapshot.'));
      }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > o.maxBytes) {
          res.destroy();
          return done(reject, new FetchError('too_large', 'The page is too large to snapshot.'));
        }
        chunks.push(c);
      });
      res.on('end', () => done(resolve, { status, contentType, bytes: Buffer.concat(chunks) }));
      res.on('error', (e) => done(reject, new FetchError('network', e.message)));
    });
    const timer = setTimeout(() => {
      req.destroy();
      done(reject, new FetchError('timeout', 'The site took too long to respond.'));
    }, o.timeoutMs);
    req.on('error', (e) => done(reject, e instanceof FetchError ? e : new FetchError(e.code === 'ENOTFOUND' ? 'dns' : 'network', e.message)));
    req.end();
  });
}

// Returns { url, finalUrl, status, contentType, bytes?, text? }. Throws FetchError.
export async function safeFetch(rawUrl, options = {}) {
  const o = { ...FETCH_DEFAULTS, ...options };
  let url = checkUrl(rawUrl, o);
  for (let hop = 0; hop <= o.maxRedirects; hop++) {
    const r = await requestOnce(url, o);
    if (r.redirect) {
      url = checkUrl(r.redirect, o);
      continue;
    }
    const out = { url: rawUrl, finalUrl: url.href, status: r.status, contentType: r.contentType };
    if (r.bytes) {
      out.bytes = r.bytes;
      out.text = charsetOf(r.contentType).decode(r.bytes);
    }
    return out;
  }
  throw new FetchError('redirects', 'Too many redirects.');
}

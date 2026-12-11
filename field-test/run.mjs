// Field test: real articles through Bedrock's real analysis. Pages are fetched with curl (this container
// can only reach the internet through a proxy); everything after the fetch is Bedrock's own code.
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../bedrock/src/db.js';
import { runTrace } from '../bedrock/src/trace.js';

const tmp = mkdtempSync(join(tmpdir(), 'ft-'));
let n = 0;
const UA = 'BedrockBot/0.1 (provenance tracer)';
function curlFetch(url) {
  const out = join(tmp, String(n++));
  return new Promise((resolve, reject) => {
    execFile('curl', ['-sL', '-m', '15', '--max-redirs', '5', '--max-filesize', '3000000', '-A', UA, '-o', out, '-w', '%{http_code}\t%{url_effective}\t%{content_type}', url],
      { timeout: 20000 }, (err, stdout) => {
        if (err && !stdout) return reject(Object.assign(new Error('fetch failed'), { code: 'network' }));
        const [code, finalUrl, ct] = stdout.split('\t');
        if (code === '000') return reject(Object.assign(new Error('no response'), { code: 'network' }));
        let bytes = Buffer.alloc(0); try { bytes = readFileSync(out); } catch {}
        const isText = /text\/|html|xml|json/i.test(ct || '');
        resolve({ url, finalUrl, status: Number(code), contentType: ct || null, bytes, text: isText ? bytes.toString('utf8') : undefined });
      });
  });
}

async function feed(u, k = 3) {
  const x = await curlFetch(u).catch(() => null);
  if (!x || !x.text) return [];
  const links = [...x.text.matchAll(/<item[\s\S]*?<link>\s*(?:<!\[CDATA\[)?\s*(https?:[^<\]\s]+)/g), ...x.text.matchAll(/<entry[\s\S]*?<link[^>]*href="(https?:[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  return [...new Set(links)].slice(0, k);
}
const FEEDS = ['https://feeds.bbci.co.uk/news/rss.xml', 'https://www.aljazeera.com/xml/rss/all.xml', 'https://www.gov.uk/search/news-and-communications.atom',
  'https://www.sciencedaily.com/rss/top.xml', 'https://feeds.arstechnica.com/arstechnica/index', 'https://www.theverge.com/rss/index.xml',
  'https://www.independent.co.uk/news/uk/rss', 'https://www.cbsnews.com/latest/rss/main', 'https://www.who.int/rss-feeds/news-english.xml',
  'https://www.snopes.com/feed/', 'https://www.manchestereveningnews.co.uk/news/?service=rss', 'https://www.dailymail.co.uk/news/index.rss'];
const EXTRA = ['https://en.wikipedia.org/wiki/Great_Pacific_garbage_patch', 'https://en.wikipedia.org/wiki/Microplastics',
  'https://www.theguardian.com/environment', 'https://apnews.com/', 'https://www.npr.org/sections/news/'];
const urls = [...(await Promise.all(FEEDS.map((f) => feed(f)))).flat(), ...EXTRA];
console.log('articles', urls.length);

const store = openStore(':memory:');
const results = [];
async function one(url) {
  const t0 = Date.now();
  try {
    const t = await runTrace(store, url, { fetchImpl: curlFetch });
    const r = t.result, root = r.nodes[0];
    results.push({ url, ms: Date.now() - t0, root: root.status, err: root.error || null, title: root.title, date: root.publishedAt || null,
      pages: r.nodes.length, ok: r.nodes.filter((x) => x.status === 'ok').length, failed: r.nodes.filter((x) => x.status === 'failed').length,
      copies: r.nodes.filter((x) => x.relation === 'copy').length, earlierCopy: r.earlierCopy != null, primary: r.primary.length,
      claims: r.claims.map((c) => ({ s: c.status, t: c.text.slice(0, 220), ev: c.evidence ? (c.evidence.passage || '').slice(0, 200) : null, src: c.evidence?.url || null })),
      unknowns: r.unknowns });
  } catch (e) { results.push({ url, ms: Date.now() - t0, root: 'error', err: e.message, claims: [] }); }
}
for (let i = 0; i < urls.length; i += 4) await Promise.all(urls.slice(i, i + 4).map(one));
writeFileSync('results.json', JSON.stringify(results, null, 1));
const c = (f) => results.filter(f).length;
const claims = results.flatMap((r) => r.claims);
console.log(JSON.stringify({ articles: results.length, opened: c((r) => r.root === 'ok'), blocked: c((r) => r.root !== 'ok'),
  withClaims: c((r) => r.claims.length), noClaims: c((r) => r.root === 'ok' && !r.claims.length), claims: claims.length,
  found: claims.filter((x) => x.s === 'found').length, echoed: claims.filter((x) => x.s === 'echoed').length, notFound: claims.filter((x) => x.s === 'not_found').length,
  medianSec: results.map((r) => r.ms).sort((a, b) => a - b)[results.length >> 1] / 1000, earlierCopy: c((r) => r.earlierCopy) }));
for (const r of results) console.log(`${r.root.padEnd(8)} ${String(r.claims.length).padStart(2)}c ${r.claims.filter((x) => x.s === 'found').length}f ${r.ok ?? 0}/${r.pages ?? 0}p ${(r.ms / 1000).toFixed(0)}s ${r.url.slice(0, 90)}${r.err ? ' ERR ' + r.err.slice(0, 50) : ''}`);

// Builds a provenance trail: fetch the item, follow the links it cites (bounded), snapshot every page,
// then work out dates, likely primary sources, copies and which claims are backed by a stored passage.
import { createHash, randomBytes } from 'node:crypto';
import { safeFetch, checkUrl, FETCH_DEFAULTS } from './fetcher.js';
import { extract } from './extract.js';
import { sourceType, selectLinks, buildResult } from './analyze.js';

export const TRACE_TTL_DAYS = 30;

async function fetchNode(store, item, fetchOptions, fetchImpl) {
  const node = { ref: item.ref, url: item.url, depth: item.depth, parent: item.parent, linkText: item.linkText || null };
  try {
    const r = await fetchImpl(item.url, fetchOptions);
    node.finalUrl = r.finalUrl;
    node.contentType = r.contentType || null;
    if (r.status >= 400) return { ...node, status: 'failed', error: `HTTP ${r.status}` };
    if (r.text == null) {
      return { ...node, status: 'not_text', sourceType: sourceType(r.finalUrl, item.linkText || ''), title: null };
    }
    const x = extract(r.text, r.finalUrl, r.contentType);
    const sha256 = createHash('sha256').update(r.bytes).digest('hex');
    const fetchedAt = new Date().toISOString();
    const snapshotId = store.saveSnapshot({ url: item.url, finalUrl: r.finalUrl, sha256, fetchedAt, publishedAt: x.publishedAt,
      title: x.title, siteName: x.siteName, contentType: r.contentType, text: x.text });
    return { ...node, status: 'ok', snapshotId, sha256, fetchedAt, title: x.title, siteName: x.siteName, publishedAt: x.publishedAt,
      sourceType: sourceType(r.finalUrl, item.linkText || ''), text: x.text, links: x.links };
  } catch (e) {
    return { ...node, status: 'failed', error: e.code ? `${e.code}: ${e.message}` : 'unexpected error' };
  }
}

export async function runTrace(store, inputUrl, { fetchOptions = FETCH_DEFAULTS, maxNodes = 12, maxDepth = 2, perNode = 6, concurrency = 4, id, onProgress = () => {}, fetchImpl = safeFetch } = {}) {
  const start = checkUrl(inputUrl, { ...FETCH_DEFAULTS, ...fetchOptions }).href; // throws FetchError on bad input
  const nodes = [];
  const seen = new Set([start]);
  const queue = [{ ref: 0, url: start, depth: 0, parent: null }];
  let nextRef = 1;
  onProgress({ phase: 'fetching', fetched: 0, queued: 1 });
  while (queue.length && nodes.length < maxNodes) {
    const batch = queue.splice(0, Math.min(concurrency, maxNodes - nodes.length));
    const done = await Promise.all(batch.map((it) => fetchNode(store, it, fetchOptions, fetchImpl)));
    for (const n of done) {
      nodes.push(n);
      if (n.status !== 'ok' || n.depth >= maxDepth) continue;
      for (const l of selectLinks(n.finalUrl, n.links, perNode)) {
        if (seen.has(l.url) || nextRef >= maxNodes * 2) continue;
        seen.add(l.url);
        queue.push({ ref: nextRef++, url: l.url, depth: n.depth + 1, parent: n.ref, linkText: l.text });
      }
    }
    const latest = done.filter((n) => n.status === 'ok' && n.title).pop();
    onProgress({ phase: 'fetching', fetched: nodes.length, saved: nodes.filter((n) => n.snapshotId).length,
      queued: Math.min(queue.length, maxNodes - nodes.length), latest: latest ? latest.title : null });
  }
  onProgress({ phase: 'checking', fetched: nodes.length, queued: 0 });
  nodes.sort((a, b) => a.ref - b.ref);
  const result = buildResult(nodes);
  result.nodes = nodes.map(({ text, links, ...n }) => n); // text lives in snapshots, not the trace record
  const createdAt = new Date();
  const trace = {
    id: id || randomBytes(9).toString('base64url'),
    inputUrl: start,
    createdAt: createdAt.toISOString(),
    expiresAt: new Date(createdAt.getTime() + TRACE_TTL_DAYS * 86_400_000).toISOString(),
    result,
  };
  store.saveTrace(trace, nodes.filter((n) => n.snapshotId).map((n) => n.snapshotId));
  return trace;
}

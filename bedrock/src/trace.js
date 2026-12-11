// Builds a provenance trail: fetch the item, follow the links it cites (bounded), snapshot every page,
// then work out dates, likely primary sources, copies and which claims are backed by a stored passage.
import { createHash, randomBytes } from 'node:crypto';
import { safeFetch, checkUrl, FETCH_DEFAULTS } from './fetcher.js';
import { extract } from './extract.js';
import { sourceType, selectLinks, extractClaims, verifyClaim, copyShare } from './analyze.js';

export const TRACE_TTL_DAYS = 30;

async function fetchNode(store, item, fetchOptions) {
  const node = { ref: item.ref, url: item.url, depth: item.depth, parent: item.parent, linkText: item.linkText || null };
  try {
    const r = await safeFetch(item.url, fetchOptions);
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

export async function runTrace(store, inputUrl, { fetchOptions = FETCH_DEFAULTS, maxNodes = 12, maxDepth = 2, perNode = 6, concurrency = 4 } = {}) {
  const start = checkUrl(inputUrl, { ...FETCH_DEFAULTS, ...fetchOptions }).href; // throws FetchError on bad input
  const nodes = [];
  const seen = new Set([start]);
  const queue = [{ ref: 0, url: start, depth: 0, parent: null }];
  let nextRef = 1;
  while (queue.length && nodes.length < maxNodes) {
    const batch = queue.splice(0, Math.min(concurrency, maxNodes - nodes.length));
    const done = await Promise.all(batch.map((it) => fetchNode(store, it, fetchOptions)));
    for (const n of done) {
      nodes.push(n);
      if (n.status !== 'ok' || n.depth >= maxDepth) continue;
      for (const l of selectLinks(n.finalUrl, n.links, perNode)) {
        if (seen.has(l.url) || nextRef >= maxNodes * 2) continue;
        seen.add(l.url);
        queue.push({ ref: nextRef++, url: l.url, depth: n.depth + 1, parent: n.ref, linkText: l.text });
      }
    }
  }
  nodes.sort((a, b) => a.ref - b.ref);
  const root = nodes[0];
  const result = { root: null, nodes: [], claims: [], oldest: null, primary: [], unknowns: [] };
  if (root.status !== 'ok') {
    result.unknowns.push(root.status === 'not_text'
      ? 'This link is not a web page or plain text, so it could not be read. Document and image tracing come later.'
      : `The link could not be fetched (${root.error}).`);
  } else {
    const others = nodes.filter((n) => n.ref !== 0 && n.status === 'ok');
    for (const n of others) {
      const share = copyShare(root.text, n.text);
      if (share >= 0.3) n.relation = 'copy';
    }
    const independent = others.filter((n) => n.relation !== 'copy');
    const copies = others.filter((n) => n.relation === 'copy');
    result.claims = extractClaims(root.text).map((c) => {
      const v = verifyClaim(c, independent);
      if (v.status === 'found') return v;
      const echo = verifyClaim(c, copies); // a copy of the same text repeating it is not evidence
      return echo.status === 'found' ? { ...echo, status: 'echoed' } : v;
    });
    const dated = nodes.filter((n) => n.publishedAt).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
    result.oldest = dated[0] ? dated[0].ref : null;
    const earlierCopy = others.find((n) => n.relation === 'copy' && n.publishedAt && root.publishedAt && n.publishedAt < root.publishedAt);
    if (earlierCopy) result.earlierCopy = earlierCopy.ref;
    const undated = nodes.filter((n) => n.status === 'ok' && !n.publishedAt).length;
    const failed = nodes.filter((n) => n.status === 'failed').length;
    const unfound = result.claims.filter((c) => c.status !== 'found').length;
    if (!root.publishedAt) result.unknowns.push('The item does not state when it was published.');
    if (undated) result.unknowns.push(`${undated} page${undated > 1 ? 's' : ''} in the trail give${undated > 1 ? '' : 's'} no publication date.`);
    if (failed) result.unknowns.push(`${failed} linked page${failed > 1 ? 's' : ''} could not be fetched, so ${failed > 1 ? 'their' : 'its'} content is not checked.`);
    if (unfound) result.unknowns.push(`${unfound} claim${unfound > 1 ? 's were' : ' was'} not found word-for-word in any independent source. That does not make ${unfound > 1 ? 'them' : 'it'} false.`);
    if (others.length === 0) result.unknowns.push('The item links to no sources we could follow.');
    result.unknowns.push('Pages that this item did not link to are not searched yet, so earlier appearances elsewhere may exist.');
  }
  result.primary = nodes.filter((n) => n.sourceType === 'primary' && n.ref !== 0).map((n) => n.ref);
  result.root = 0;
  result.nodes = nodes.map(({ text, links, ...n }) => n); // text lives in snapshots, not the trace record
  const createdAt = new Date();
  const trace = {
    id: randomBytes(9).toString('base64url'),
    inputUrl: start,
    createdAt: createdAt.toISOString(),
    expiresAt: new Date(createdAt.getTime() + TRACE_TTL_DAYS * 86_400_000).toISOString(),
    result,
  };
  store.saveTrace(trace, nodes.filter((n) => n.snapshotId).map((n) => n.snapshotId));
  return trace;
}

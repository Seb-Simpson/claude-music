// Deterministic analysis: source typing, claim extraction, verbatim evidence matching, copy detection.
// No model output is ever shown as evidence: a claim is only "found" if a stored passage contains it.

const PRIMARY_HOSTS = /(\.gov|\.gov\.[a-z]{2}|\.mil|\.edu|\.ac\.[a-z]{2}|\.gouv\.fr|\.europa\.eu|(^|\.)who\.int|(^|\.)un\.org|(^|\.)doi\.org|(^|\.)arxiv\.org|(^|\.)courtlistener\.com|(^|\.)nih\.gov|(^|\.)legislation\.gov\.uk)$/i;
const PRIMARY_WORDS = /\b(report|study|paper|filing|ruling|judg(e)?ment|dataset|data set|minutes|statement|press release|transcript|survey|official|court|preprint)\b/i;
const FOLLOW_WORDS = /\b(source|according|reported|original|first|via|cited|read more)\b/i;
const DOC_EXT = /\.(pdf|csv|xlsx?|docx?|json)(\?|$)/i;
const SKIP = /\/(share|sharer|intent\/tweet|login|signin|subscribe|privacy|terms|cookies?)\b|^mailto:|whatsapp|\.(jpe?g|png|gif|webp|mp4|mp3|zip)(\?|$)/i;

export function sourceType(url, linkText = '') {
  let host = '';
  try { host = new URL(url).hostname; } catch { return 'secondary'; }
  if (PRIMARY_HOSTS.test(host) || DOC_EXT.test(url) || PRIMARY_WORDS.test(linkText)) return 'primary';
  return 'secondary';
}

export function selectLinks(pageUrl, links, limit = 6) {
  const host = new URL(pageUrl).hostname;
  return links
    .filter((l) => l.url !== pageUrl && !SKIP.test(l.url))
    .map((l) => {
      const external = new URL(l.url).hostname !== host;
      const score = (external ? 2 : 0) + (PRIMARY_WORDS.test(l.text) || PRIMARY_WORDS.test(l.url) ? 3 : 0) + (FOLLOW_WORDS.test(l.text) ? 2 : 0) + (sourceType(l.url, l.text) === 'primary' ? 3 : 0);
      return { ...l, score };
    })
    .filter((l) => l.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function normalize(s) {
  return s.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
}

export function sentences(text) {
  return text
    .split('\n')
    .flatMap((p) => p.split(/(?<=[.!?…]["”’)]?)\s+(?=["“‘(]?[\p{Lu}\d])/u))
    .map((s) => s.trim())
    .filter(Boolean);
}

const STOP = new Set('that this with from have were their there which would about after said says been into they will more than also over what when where while them then other some these those just only very most such being because could should'.split(' '));
const contentWords = (s) => new Set(normalize(s).split(' ').filter((w) => w.length >= 4 && !STOP.has(w)));
const NUMBER = /\b\d[\d,.]*\s?(%|percent|per cent|million|billion|thousand|trillion)?/gi;
const isYear = (n) => /^(19|20)\d\d$/.test(n.trim());

export function extractClaims(text, max = 10) {
  const out = [];
  for (const s of sentences(text)) {
    if (s.length < 40 || s.length > 400) continue;
    const quotes = [...s.matchAll(/[“"]([^”"]{12,300})[”"]/g)].map((m) => m[1].trim()).filter((q) => q.split(/\s+/).length >= 4);
    const numbers = (s.match(NUMBER) || []).map((n) => n.trim()).filter((n) => !isYear(n) && /\d/.test(n));
    if (quotes.length || numbers.length) out.push({ text: s, quotes, numbers });
  }
  return [...out.filter((c) => c.quotes.length), ...out.filter((c) => !c.quotes.length)].slice(0, max);
}

// sources: [{ ref, url, title, text }] -> claim with status 'found' | 'not_found' and evidence passage.
export function verifyClaim(claim, sources) {
  for (const q of claim.quotes) {
    const nq = normalize(q);
    for (const src of sources) {
      const passage = sentences(src.text).find((s) => normalize(s).includes(nq));
      if (passage) return { ...claim, status: 'found', method: 'exact quote', evidence: { ref: src.ref, url: src.url, title: src.title, passage } };
    }
  }
  const words = contentWords(claim.text);
  for (const n of claim.numbers) {
    const nn = normalize(n);
    for (const src of sources) {
      for (const s of sentences(src.text)) {
        if (!(' ' + normalize(s) + ' ').includes(' ' + nn + ' ')) continue;
        const sw = contentWords(s);
        const overlap = [...words].filter((w) => sw.has(w)).length / Math.max(words.size, 1);
        if (overlap >= 0.4) return { ...claim, status: 'found', method: 'same number and wording', evidence: { ref: src.ref, url: src.url, title: src.title, passage: s } };
      }
    }
  }
  return { ...claim, status: 'not_found', evidence: null };
}

// Share of the root's substantial sentences that appear verbatim in another text.
export function copyShare(rootText, otherText) {
  const rs = sentences(rootText).filter((s) => s.length >= 60).map(normalize);
  if (rs.length < 2) return 0;
  const other = normalize(otherText);
  return rs.filter((s) => other.includes(s)).length / rs.length;
}

// Turns fetched trail nodes ({ref, status, text, publishedAt, sourceType, ...}, root has ref 0) into the trace result.
// Shared by the server and the in-browser demo so both apply exactly the same rules.
export function buildResult(nodes) {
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
  return result;
}

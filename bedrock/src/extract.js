// Turns fetched HTML/plain text into plain facts: title, site, publish date, readable text and links.
// Output is plain text only; fetched markup is never rendered back to users.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', copy: '©', reg: '®', laquo: '«', raquo: '»',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

function attrs(s) {
  const o = {};
  for (const m of s.matchAll(/([^\s=/]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    o[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return o;
}

export function validDate(s, now = Date.now()) {
  if (!s) return null;
  const t = Date.parse(String(s).trim());
  if (Number.isNaN(t) || t < Date.UTC(1990, 0, 1) || t > now + 86_400_000) return null;
  return new Date(t).toISOString();
}

const collapse = (s) => s.replace(/[ \t\f\v ]+/g, ' ').trim();

function toText(fragment) {
  const t = fragment
    .replace(/<\/?(p|div|br|li|h[1-6]|blockquote|tr|section|article|figcaption|dd|dt|pre|ul|ol|table)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');
  return decodeEntities(t).split('\n').map(collapse).filter(Boolean).join('\n');
}

function absolute(href, base) {
  try {
    const u = new URL(href, base);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    u.hash = '';
    return u.href;
  } catch {
    return null;
  }
}

export function extract(body, baseUrl, contentType = 'text/html') {
  const host = new URL(baseUrl).hostname;
  if (/^text\/plain/i.test(contentType)) {
    const text = body.split('\n').map(collapse).filter(Boolean).join('\n');
    const links = [...new Set(text.match(/https?:\/\/[^\s<>"')\]]+/g) || [])].map((url) => ({ url, text: '' }));
    return { title: (text.split('\n')[0] || host).slice(0, 200), siteName: host, publishedAt: null, canonical: null, text, links };
  }
  const html = body.replace(/<!--[\s\S]*?-->/g, ' ');
  const metas = [...html.matchAll(/<meta\b([^>]*)>/gi)].map((m) => attrs(m[1]));
  const meta = (k) => metas.find((a) => (a.property || a.name || a.itemprop || '').toLowerCase() === k)?.content;
  const ld = [...html.matchAll(/"datePublished"\s*:\s*"([^"]{6,40})"/g)].map((m) => m[1]);
  const timeTag = (/<time\b[^>]*\bdatetime\s*=\s*["']([^"']+)["']/i.exec(html) || [])[1];
  const publishedAt = [meta('article:published_time'), meta('og:published_time'), meta('datepublished'),
    meta('date'), meta('pubdate'), meta('dc.date'), meta('dc.date.issued'), ...ld, timeTag].map((d) => validDate(d)).find(Boolean) || null;
  const titleTag = (/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1];
  const title = collapse(meta('og:title') || decodeEntities(titleTag || '')) || host;
  const canonTag = [...html.matchAll(/<link\b([^>]*)>/gi)].map((m) => attrs(m[1])).find((a) => /\bcanonical\b/i.test(a.rel || ''));

  let doc = html.replace(/<(script|style|noscript|template|svg|iframe|object|head)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  const pick = (t) => (new RegExp(`<${t}\\b[^>]*>([\\s\\S]*)</${t}\\s*>`, 'i').exec(doc) || [])[1];
  doc = (pick('article') || pick('main') || pick('body') || doc).replace(/<(nav|header|footer|aside|form)\b[\s\S]*?<\/\1\s*>/gi, ' ');

  const links = [];
  const seen = new Set();
  for (const m of doc.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const url = absolute(attrs(m[1]).href || '', baseUrl);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    links.push({ url, text: collapse(toText(m[2]).replace(/\n/g, ' ')).slice(0, 200) });
  }
  return {
    title: title.slice(0, 300),
    siteName: collapse(meta('og:site_name') || '') || host,
    publishedAt,
    canonical: canonTag ? absolute(canonTag.href || '', baseUrl) : null,
    text: toText(doc),
    links,
  };
}

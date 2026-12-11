// Server-rendered HTML. Every interpolated value is escaped unless explicitly wrapped in raw().
const RAW = Symbol('raw');
export const raw = (s) => ({ [RAW]: String(s) });
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(fmt).join('') : v[RAW] !== undefined ? v[RAW] : esc(v));
export function h(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += fmt(v) + strings[i + 1]; });
  return raw(out);
}

const safeHref = (u) => (/^https?:\/\//i.test(u || '') ? u : '#');
const ext = (url, label) => h`<a href="${safeHref(url)}" rel="nofollow noopener noreferrer ugc">${label || url}</a>`;
const day = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : null);
const when = (iso) => (iso ? new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : null);

export function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="stylesheet" href="/static/style.css"></head>
<body><header class="top"><a href="/" class="brand">Bedrock</a><nav><a href="/method">Method</a></nav></header>
<main>${fmt(body)}</main>
<footer>Bedrock v0.1 · evidence, not verdicts · <a href="/method">how this works</a></footer></body></html>`;
}

const inputs = (url = '', text = '') => h`
<form method="post" action="/trace" class="box">
  <label for="url">Paste a link</label>
  <input id="url" name="url" type="url" required maxlength="2000" placeholder="https://example.com/story" value="${url}">
  <button type="submit">Trace it</button>
</form>
<form method="post" action="/search" class="box">
  <label for="text">Or paste a quote or forwarded message</label>
  <textarea id="text" name="text" required maxlength="2000" rows="3">${text}</textarea>
  <button type="submit" class="ghost">Find where it appears</button>
  <p class="hint">Pasted text is searched and then discarded. It is not stored.</p>
</form>`;

export const home = (error) => page('Bedrock: see what a story stands on', h`
<section class="hero"><h1>See what a story stands on.</h1>
<p>Paste a link. Bedrock follows what it cites, saves a fingerprinted copy of every page, and shows which claims are backed by a passage you can read yourself.</p></section>
${error ? h`<p class="error" role="alert">${error}</p>` : ''}
${inputs()}`);

const STATUS = { ok: 'Snapshotted', not_text: 'Not a web page (not read)', failed: 'Could not fetch' };

function nodeRow(n, r) {
  const tags = [
    n.ref === 0 ? h`<span class="tag">This item</span>` : '',
    n.sourceType === 'primary' ? h`<span class="tag p">Likely primary source</span>` : '',
    n.relation === 'copy' ? h`<span class="tag c">Shares its text</span>` : '',
    r.oldest === n.ref ? h`<span class="tag o">Oldest dated</span>` : '',
  ];
  return h`<li class="node d${Math.min(n.depth, 3)}" id="n${n.ref}">
  <div class="nt">${ext(n.finalUrl || n.url, n.title || n.url)} ${tags}</div>
  <div class="meta">${n.siteName || ''}${n.publishedAt ? h` · published ${day(n.publishedAt)}` : ' · no date given'} · ${STATUS[n.status]}${n.error ? h` (${n.error})` : ''}</div>
  ${n.parent != null ? h`<div class="meta">Cited by <a href="#n${n.parent}">#${n.parent}</a>${n.linkText ? h` as “${n.linkText}”` : ''}</div>` : ''}
  ${n.sha256 ? h`<div class="meta mono">sha256 ${n.sha256.slice(0, 16)}… · saved ${when(n.fetchedAt)}</div>` : ''}
</li>`;
}

export function trace(t) {
  const r = t.result;
  const byRef = Object.fromEntries(r.nodes.map((n) => [n.ref, n]));
  const root = byRef[0];
  const found = r.claims.filter((c) => c.status === 'found').length;
  const oldest = r.oldest != null ? byRef[r.oldest] : null;
  return page(`Trail: ${root.title || root.url}`, h`
<section class="item">
  <p class="k">Provenance trail</p>
  <h1>${root.title || root.url}</h1>
  <p class="meta">${ext(root.finalUrl || root.url)}${root.publishedAt ? h` · published ${day(root.publishedAt)}` : ''}</p>
  <div class="figs">
    <div><b>${r.nodes.filter((n) => n.status === 'ok').length}</b>pages saved</div>
    <div><b>${r.primary.length}</b>likely primary sources</div>
    <div><b>${found}/${r.claims.length}</b>claims found in a source</div>
  </div>
</section>
${r.earlierCopy != null ? h`<section class="alert"><h2>An earlier copy exists</h2><p>${ext(byRef[r.earlierCopy].finalUrl, byRef[r.earlierCopy].title)} contains much of the same text and was published ${day(byRef[r.earlierCopy].publishedAt)}, before this item.</p></section>` : ''}
${oldest ? h`<section><h2>Oldest dated item in this trail</h2><p>${ext(oldest.finalUrl || oldest.url, oldest.title)} · ${day(oldest.publishedAt)}</p></section>` : ''}
<section><h2>Claims</h2>
${r.claims.length ? h`<ol class="claims">${r.claims.map((c) => h`<li class="claim ${c.status}">
  <p class="ct">${c.text}</p>
  ${c.status === 'found'
    ? h`<p class="st">Found in a cited source (${c.method})</p><blockquote>${c.evidence.passage}</blockquote><p class="meta">${ext(c.evidence.url, c.evidence.title)} · <a href="#n${c.evidence.ref}">trail #${c.evidence.ref}</a></p>`
    : c.status === 'echoed'
      ? h`<p class="st">Only repeated in a copy of this same text, not independently sourced</p><p class="meta">${ext(c.evidence.url, c.evidence.title)} · <a href="#n${c.evidence.ref}">trail #${c.evidence.ref}</a></p>`
      : h`<p class="st">Not found in any fetched source</p>`}
</li>`)}</ol>` : h`<p>No checkable claims (quotes or figures) were found in this item.</p>`}
</section>
<section><h2>The trail</h2><ol class="trail">${r.nodes.map((n) => nodeRow(n, r))}</ol></section>
<section><h2>What we don't know</h2><ul>${r.unknowns.map((u) => h`<li>${u}</li>`)}</ul></section>
<section class="share"><p>Share this trail: <span class="mono">/trace/${t.id}</span>. It expires on ${day(t.expiresAt)}. <a href="/api/trace/${t.id}">JSON</a></p></section>`);
}

export const search = (text, results) => page('Where this text appears', h`
<section><p class="k">Text search</p><h1>Where this text appears</h1>
<blockquote>${text.slice(0, 400)}${text.length > 400 ? '…' : ''}</blockquote>
${results.length
    ? h`<p>Found in ${results.length} saved page${results.length > 1 ? 's' : ''}, oldest first.</p><ol class="trail">${results.map((s) => h`<li class="node"><div class="nt">${ext(s.url, s.title || s.url)}</div><div class="meta">${s.site_name || ''} · ${s.published_at ? `published ${day(s.published_at)}` : 'no date given'} · saved ${when(s.fetched_at)}</div></li>`)}</ol>`
    : h`<p>This text does not appear in any page Bedrock has saved. Bedrock only searches pages it has already traced, so this is not proof it is new or false.</p>`}
<p class="hint">Your text was not stored.</p></section>
${inputs('', '')}`);

export const method = () => page('How Bedrock works', h`
<section><h1>How Bedrock works</h1>
<h2>What a trace does</h2>
<ol><li>Fetches the page you paste, plus up to 11 pages it links to that look like sources, two levels deep.</li>
<li>Saves the readable text of each page with a SHA-256 fingerprint and the time it was saved.</li>
<li>Pulls out sentences with direct quotes or figures, and looks for each one word-for-word in the pages it cites.</li>
<li>Reads publication dates the pages declare about themselves, and flags pages that share much of the same text.</li></ol>
<h2>What the labels mean</h2>
<ul><li><b>Found in a cited source</b>: a saved page contains the quote exactly, or the same figure in matching wording. Click through and read it.</li>
<li><b>Only repeated in a copy</b>: the only page saying it shares most of its text with the item, so it is an echo, not a source.</li>
<li><b>Not found</b>: we could not find it in the pages we fetched. It may still be true.</li>
<li><b>Likely primary source</b>: a guess from the address and link text (government, court, university, official documents). Check it.</li></ul>
<h2>What Bedrock will not do</h2>
<ul><li>No true/false verdicts, bias scores or ratings of outlets.</li><li>No feed, no ads, no tracking scripts. This site runs no JavaScript in your browser.</li>
<li>No AI writing evidence. Every passage shown is copied from a saved page.</li></ul>
<h2>Privacy</h2><p>No accounts. Traces expire after 30 days. Text you paste into the search box is not stored. We do not log IP addresses.</p></section>`);

export const notFound = () => page('Not found', h`<section><h1>Trail not found</h1><p>It may have expired. Trails are kept for 30 days.</p><p><a href="/">Trace something</a></p></section>`);
export const errorPage = (msg) => page('Something went wrong', h`<section><h1>Something went wrong</h1><p>${msg}</p><p><a href="/">Back</a></p></section>`);

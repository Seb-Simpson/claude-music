// Server-rendered HTML. Every interpolated value is escaped unless explicitly wrapped in raw().
// Design and wording follow design-room/final/SPEC.md (agreed by all six designers).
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
const longDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null);
const when = (iso) => (iso ? new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : null);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const host = (u) => { try { return new URL(u).hostname; } catch { return u; } };
export const slug = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

const LOGO = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect x="4" y="4" width="56" height="56" fill="#0B3C6F"/><rect x="12" y="12" width="40" height="8" fill="#FAFAF7"/><rect x="12.75" y="26.75" width="38.5" height="10.5" fill="none" stroke="#FAFAF7" stroke-width="1.5"/><rect x="15" y="29" width="34" height="6" fill="#FAFAF7" fill-opacity=".45"/><rect x="13" y="43" width="38" height="8" fill="none" stroke="#FAFAF7" stroke-width="2" stroke-dasharray="6 3"/></svg>`;

export function page(title, body, { head = '', script = false } = {}) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/static/style.css">
<link rel="icon" href="/static/logo.svg" type="image/svg+xml"><link rel="icon" href="/static/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/static/icon-192.png"><link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#0B3C6F">${fmt(head)}${script ? '\n<script src="/static/share.js" defer></script>' : ''}</head>
<body><a class="skip" href="#main">Skip to content</a>
<header class="top"><a href="/" class="brand">${LOGO}<span>Bedrock</span></a><nav><a href="/method">Method</a></nav></header>
<main id="main">${fmt(body)}</main>
<footer><a href="/method">Method</a> · Evidence, not verdicts</footer></body></html>`;
}

// One shared 1200x630 card (static/og-card.png); the per-trail counts travel in og:title and og:description.
const ogImage = (origin) => h`<meta property="og:image" content="${origin}/static/og-card.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Bedrock: see what a story stands on"><meta name="twitter:card" content="summary_large_image">`;

const checkForm = (value = '') => h`
<form method="post" action="/check" class="check">
  <label for="q">Paste a link or a message</label>
  <textarea id="q" name="q" required maxlength="4000" rows="4" placeholder="Paste a link or a message here">${value}</textarea>
  <button type="submit">Check the sources</button>
</form>`;

export const home = (error, value = '', origin = '') => page('Bedrock: see what a story stands on', h`
<section class="hero"><h1>See what a story stands on.</h1>
<p class="lede">Paste a link or a forwarded message.</p>
${error ? h`<p class="error" role="alert">${error}</p>` : ''}
${checkForm(value)}
<p class="small">No accounts. No ads. No tracking.</p></section>
<section><p class="try"><a href="/example">Try an example →</a></p>
<h2>How it works</h2>
<ol class="how"><li>We follow the links it cites.</li><li>We save a sealed copy of each page.</li><li>You read the passages yourself.</li></ol></section>`,
{ head: h`<meta property="og:title" content="Bedrock: see what a story stands on"><meta property="og:description" content="Paste a link or a forwarded message. Bedrock follows what it cites and shows you the passages.">${ogImage(origin)}` });

// ---------- progress ----------
const STEPS = ['Reading the story', 'Following its links', 'Saving sealed copies', 'Matching quotes'];
// job: { done: finished steps 0..4, fetched, queued, saved, latest, started }. seen: steps already shown done last refresh.
export function progress(id, job, seen = 0, now = Date.now()) {
  const done = job.done;
  const lines = STEPS.map((label, i) => {
    let extra = '';
    if (i === 1 && job.fetched > 0) extra = ` (${Math.max(0, job.fetched - 1)} of ${Math.max(0, job.fetched - 1 + job.queued)})`;
    if (i === 2 && job.saved) extra = ` (${job.saved})`;
    const state = i < done ? 'done' : i === done || (i === 2 && done === 1) ? 'now' : 'todo';
    return h`<li class="${state}${i < done && i >= seen ? ' new' : ''}"><span class="n">${i + 1}</span> <b>${label}</b>${extra}${state === 'done' ? h` <span class="d">done</span>` : ''}</li>`;
  });
  return page('Checking the sources · Bedrock', h`
<div class="bar b${done}" aria-hidden="true"></div>
<section><h1>Checking the sources</h1>
<ol class="ledger" aria-live="polite">${lines}</ol>
${job.latest ? h`<p class="live">Found: ${job.latest}</p>` : ''}
<p>Usually 20 to 40 seconds. You can leave this open.</p>
${now - job.started > 12_000 ? h`<p class="small">Slow sites take longer.</p>` : ''}</section>`,
  { head: raw(`<meta http-equiv="refresh" content="3;url=/trace/${esc(id)}?s=${done}">`) });
}

// ---------- trail ----------
const MARK = { found: 'Found in a cited source', echoed: 'Only repeated in a copy', not_found: 'Not found in the linked sources' };

function claimCard(c, t) {
  const pageLink = (ref) => h`<a href="${t.base}/page/${ref}">Read it in the saved page</a>`;
  return h`<li class="claim ${c.status}">
  <p class="ct">${c.text}</p>
  <p class="lab"><span class="sq" aria-hidden="true"></span>${MARK[c.status]}</p>
  ${c.status === 'found'
    ? h`<blockquote>${c.evidence.passage}</blockquote><p class="src">${c.evidence.title || c.evidence.url} · ${pageLink(c.evidence.ref)}</p>`
    : c.status === 'echoed'
      ? h`<p class="note">Same words, not new evidence.</p><p class="src">${c.evidence.title || c.evidence.url} · ${pageLink(c.evidence.ref)}</p>`
      : h`<p class="note">Not found does not mean false.</p>`}
</li>`;
}

function shareRow(t) {
  const msg = `I checked this on Bedrock: ${t.url}`;
  return h`<div class="share">
  <a class="sbtn" href="${t.url}" data-copy="${t.url}">Copy link</a>
  <a class="sbtn" href="https://wa.me/?text=${encodeURIComponent(msg)}" rel="noopener noreferrer">Send on WhatsApp</a>
  <button class="sbtn" type="button" data-share="${t.url}" data-text="I checked this on Bedrock:" hidden>Share</button>
</div>`;
}

export function summaryCounts(r) {
  const n = r.claims.length;
  const found = r.claims.filter((c) => c.status === 'found').length;
  const notFound = r.claims.filter((c) => c.status === 'not_found').length;
  return { n, found, notFound, echoed: n - found - notFound };
}

// t: stored trace. opts.origin: absolute site origin for share links. opts.example: render as the built-in example.
export function trace(t, { origin = '', example = false } = {}) {
  const r = t.result;
  const byRef = Object.fromEntries(r.nodes.map((n) => [n.ref, n]));
  const root = byRef[0];
  const title = root.title || root.url;
  const base = example ? '/example' : `/trace/${t.id}`;
  const path = example ? '/example' : `/trace/${t.id}/${slug(title) || 'trail'}`;
  const view = { ...t, base, url: origin + path };
  const { n, found, notFound } = summaryCounts(r);
  const summary = root.status !== 'ok' ? 'We could not open that page. Its claims are unchecked, not cleared.'
    : n === 0 ? 'We found no quotes or figures to check in this story.'
      : `We checked ${plural(n, 'claim', 'claims')}. ${found} ${found === 1 ? 'is' : 'are'} in a cited source.`;
  const head = h`
<meta property="og:type" content="article"><meta property="og:site_name" content="Bedrock">
<meta property="og:title" content="${found} of ${plural(n, 'claim', 'claims')} found in a cited source">
<meta property="og:description" content="${title}. ${notFound} not found in the linked sources. See the lines yourself.">
<meta property="og:url" content="${view.url}">${ogImage(origin)}`;
  const oldest = r.oldest != null ? byRef[r.oldest] : null;
  const timeline = [...r.nodes].sort((a, b) => (a.publishedAt || '9').localeCompare(b.publishedAt || '9'));
  const tags = (x) => [x.ref === 0 && 'This story', x.sourceType === 'primary' && 'Likely primary source', x.relation === 'copy' && 'Shares its text', r.oldest === x.ref && 'Oldest dated'].filter(Boolean);
  const STATUS = { ok: 'Sealed copy saved', not_text: 'Not a web page, not read', failed: 'Could not open' };
  return page(`${title} · Bedrock`, h`
${example ? h`<p class="note box">This is an example trail, made from a small test news site.</p>` : ''}
<section class="item">
  <h1>${title}</h1>
  <p class="src">${root.siteName ? h`${root.siteName} · ` : ''}${ext(root.finalUrl || root.url, host(root.finalUrl || root.url))}${root.publishedAt ? h` · published ${longDate(root.publishedAt)}` : ''}</p>
  <p class="summary">${summary}</p>
  ${shareRow(view)}
</section>
${r.earlierCopy != null ? h`<section class="note box"><h2>An earlier copy exists</h2><p>${ext(byRef[r.earlierCopy].finalUrl, byRef[r.earlierCopy].title)} has much of the same text and was published ${longDate(byRef[r.earlierCopy].publishedAt)}, before this story.</p></section>` : ''}
${oldest ? h`<section><h2>Oldest dated page</h2><p>${ext(oldest.finalUrl || oldest.url, oldest.title)} · ${longDate(oldest.publishedAt)}</p></section>` : ''}
${n ? h`<section><h2>Claims</h2><ol class="claims">${r.claims.map((c) => claimCard(c, view))}</ol></section>` : ''}
<section><h2>Sources timeline</h2><ol class="timeline">${timeline.map((x) => h`<li id="n${x.ref}">
  <p class="when">${x.publishedAt ? longDate(x.publishedAt) : 'No date given'}</p>
  <p class="nt">${x.snapshotId ? h`<a href="${base}/page/${x.ref}">${x.title || x.url}</a>` : x.title || x.url}</p>
  <p class="small">${x.siteName ? h`${x.siteName} · ` : ''}${STATUS[x.status]}${tags(x).length ? h` · ${tags(x).join(' · ')}` : ''}</p>
</li>`)}</ol></section>
<section><h2>What we don't know</h2><ul>${r.unknowns.map((u) => h`<li>${u}</li>`)}</ul></section>
<section><details><summary>Technical details</summary>
<p>Trail ID <code>${t.id || 'example'}</code>. Made ${when(t.createdAt)}. ${example ? '' : h`<a href="/api/trace/${t.id}">Raw data (JSON)</a>`}</p>
<ol class="tech">${r.nodes.map((x) => h`<li><span>${x.finalUrl || x.url}</span>${x.sha256 ? h`<br>SHA-256 <code>${x.sha256}</code><br>Saved ${when(x.fetchedAt)}` : h`<br>${STATUS[x.status]}${x.error ? h` (${x.error})` : ''}`}</li>`)}</ol>
</details></section>
<section class="foot">${shareRow(view)}${example ? '' : h`<p class="small">Saved until ${longDate(t.expiresAt)}.</p>`}</section>`, { head, script: true });
}

export const savedPage = (snap, back) => page(`Saved copy: ${snap.title || snap.url} · Bedrock`, h`
<section><p><a href="${back}">← Back to the trail</a></p>
<h1>${snap.title || snap.url}</h1>
<p class="src">Sealed copy of ${ext(snap.final_url || snap.url, host(snap.final_url || snap.url))}, saved ${when(snap.fetched_at)}.${snap.published_at ? h` The page says it was published ${longDate(snap.published_at)}.` : ''}</p>
<div class="saved">${snap.text.split(/\n+/).filter(Boolean).map((p) => h`<p>${p}</p>`)}</div>
<details><summary>Technical details</summary><p>SHA-256 <code>${snap.sha256}</code></p></details></section>`);

export const search = (text, results) => page('Where this text appears · Bedrock', h`
<section><h1>Where this text appears</h1>
<blockquote>${text.slice(0, 400)}${text.length > 400 ? '…' : ''}</blockquote>
${results.length
    ? h`<p class="summary">Found in ${results.length} saved page${results.length > 1 ? 's' : ''}, oldest first.</p><ol class="timeline">${results.map((s) => h`<li><p class="when">${s.published_at ? longDate(s.published_at) : 'No date given'}</p><p class="nt">${ext(s.url, s.title || s.url)}</p><p class="small">${s.site_name ? h`${s.site_name} · ` : ''}saved ${when(s.fetched_at)}</p></li>`)}</ol>`
    : h`<p class="summary">This text is not in any page Bedrock has saved.</p><p>Bedrock only searches pages it has already checked, so this does not show the text is new.</p>`}
<p class="small">Your text was not stored.</p></section>
<section>${checkForm()}</section>`);

export const method = (origin = '') => page('How Bedrock works', h`
<section><h1>How Bedrock works</h1>
<p class="lede">Bedrock shows you what a story stands on. It does not tell you what to think.</p>
<h2>What a check does</h2>
<ol><li>Opens the page you paste, plus up to 11 pages it links to that look like sources, two levels deep.</li>
<li>Saves a sealed copy of each page: its readable text and the time it was saved. A check code under Technical details shows the copy has not changed.</li>
<li>Picks out sentences with direct quotes or figures, and looks for each one word for word in the pages it cites.</li>
<li>Reads the dates pages give for themselves, and notes pages that share most of their text.</li></ol>
<h2>What the labels mean</h2>
<ul class="claims legend">
<li class="claim found"><p class="lab"><span class="sq" aria-hidden="true"></span>Found in a cited source</p><p>A saved page has the quote exactly, or the same figure in matching words. Read it yourself.</p></li>
<li class="claim echoed"><p class="lab"><span class="sq" aria-hidden="true"></span>Only repeated in a copy</p><p>The only page that says it shares most of its text with the story. Same words, not new evidence.</p></li>
<li class="claim not_found"><p class="lab"><span class="sq" aria-hidden="true"></span>Not found in the linked sources</p><p>We could not find it in the pages we opened. Not found does not mean false.</p></li></ul>
<h2>What Bedrock will not do</h2>
<ul><li>No verdicts and no ratings of outlets.</li><li>No ads and no tracking. Every page works with JavaScript turned off.</li>
<li>No AI writing evidence. Every passage shown is copied from a saved page.</li></ul>
<h2>Check from anywhere</h2>
<p>On a phone, add Bedrock to your home screen, then use Share on any story and pick Bedrock.</p>
<p>On a computer, drag this button to your bookmarks bar: <a class="sbtn" href="${raw(`javascript:location.href='${esc(origin)}/?u='+encodeURIComponent(location.href)`)}">Check with Bedrock</a></p>
<h2>Privacy</h2><p>No accounts. Trails are kept for 30 days so you can share them. Text you paste is searched and not stored. We do not log IP addresses.</p></section>`);

export const notFound = () => page('Not found · Bedrock', h`<section><h1>Trail not found</h1><p>It may have expired. Trails are kept for 30 days.</p><p><a href="/">Check a story</a></p></section>`);
export const errorPage = (msg) => page('Something went wrong · Bedrock', h`<section><h1>Something went wrong</h1><p>${msg}</p><p><a href="/">Back</a></p></section>`);

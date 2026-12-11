# Bedrock v0.1: see what a story stands on

Paste a link. Bedrock fetches it, follows the sources it cites, saves a fingerprinted copy of every page,
and shows which claims are backed by a passage you can read yourself. It gives no verdicts and has no feed.
The winning proposal from the agent election is `../election/candidates/C25.md`.

## Run it

```bash
node --version   # 22.13 or newer (uses built-in node:sqlite)
npm test         # 12 tests, offline (a local fixture site stands in for the web)
npm start        # http://127.0.0.1:3000, data in ./data/bedrock.db
```
Environment: `PORT`, `HOST`, `BEDROCK_DB`, `TRUST_PROXY=1` (only behind a proxy you control that sets X-Forwarded-For).

## What v0.1 does
- **Trace a link**: fetch the page plus up to 11 cited pages, 2 levels deep, prioritising external and source-like links.
- **Snapshots**: readable text plus SHA-256 of the exact bytes and fetch time, deduplicated by (url, hash).
- **Claim cards**: sentences with direct quotes or figures, checked word-for-word against independent cited pages.
  The statuses are *found* (with the passage), *echoed* (only a copy of the same text repeats it) and *not found*.
- **Copies and dates**: flags pages that share most of the item's text, and an earlier copy if one exists.
  Shows the oldest dated item and labels likely primary sources (heuristic: .gov/.edu/courts/documents).
- **"What we don't know"**: undated pages, failed fetches, unsupported claims and the limits of the search.
- **Text search**: finds a pasted quote in pages already saved. The text is not stored.
- **Shareable trail** at `/trace/:id`, with JSON at `/api/trace/:id`. Trails expire after 30 days, and orphaned snapshots are purged.

## Security model
| Threat | Defence in v0.1 |
|---|---|
| SSRF through the fetcher | Only http and https on ports 80 and 443. No credentials in URLs. Every DNS answer is checked, and private, loopback, link-local, CGNAT, multicast and v4-mapped/NAT64/6to4 addresses are refused. The connection is pinned to the checked address. Redirects are re-checked on every hop (max 5). |
| Resource exhaustion | 10 s timeout, 3 MB cap, at most 12 pages per trace, 16 KB form bodies, per-IP rate limits (5 traces and 20 searches a minute). |
| XSS from hostile pages | Fetched HTML is never rendered: it is reduced to text, and every value is escaped. There is no client JavaScript, and the CSP is `default-src 'none'`. External links get `rel="nofollow noopener noreferrer ugc"`. |
| CSRF and clickjacking | Cross-site POSTs are refused (Sec-Fetch-Site, with an Origin fallback). `frame-ancestors 'none'`. |
| Fabricated evidence | No AI in the evidence path. A claim is "found" only if a saved page contains it. Copies of the same text do not count. |
| Privacy | No accounts or cookies, no IP logging, pasted text discarded, traces expire after 30 days, referrer sent only within the site. |
| Supply chain | No runtime or dev dependencies: Node standard library only. |

## Known limits (next steps)
- Traces run inside the request (up to ~20 s). Next: a job queue with isolated fetch workers that have no internal network access.
- HTML parsing is regex-based. Next: a hardened parser running in a worker sandbox.
- Search covers only pages already saved. Next: archive lookups (e.g. the Wayback Machine) and a wider evidence index.
- PDFs and images are noted but not read. Next: PDF text extraction, then image provenance with C2PA.
- "Disputed" and "opinion" labels need a claim model. When added, it must quote stored passages and pass a verbatim check, as the proposal requires.
- SQLite on one machine. Next: Postgres, an object store for raw snapshots, and backups.

## Demo and deployment
- `node demo/build.mjs` builds `demo/index.html`: one static page that runs the real `analyze.js` and `views.js` in the browser.
  It opens on an example trail and has a paste-your-own-text mode. It cannot fetch links: that needs the server.
- `render.yaml` (repo root) deploys the full server to Render: New, then Blueprint, then this repo and branch.
  The free plan's disk is wiped on restart, so trails don't survive a redeploy. Add a persistent disk mounted at `bedrock/data` to keep them.

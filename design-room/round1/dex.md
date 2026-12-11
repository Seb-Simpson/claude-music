# DEX, Round 1: STRATA (keep the name Bedrock)

**Idea:** Every story sits on layers. Bedrock digs down through them. The whole brand is one image: a stack of horizontal strata with a drill line through it. One signature animation: **The Dig** (the layers appear one by one as sources are found). Name stays: "Bedrock" already means "what's solid underneath", and it cannot sound like a judge.

## 1-2. Concept and logo
Mark in `dex-logo.svg`: rounded ink tile, three strata bands (sand, slate-blue, amber bedrock) pierced by a vertical drill line ending in a pointer. Reads at 16px as a favicon (three stripes and a line). Wordmark: "Bedrock" in Fraunces 700, tight, with the mark to its left.

## 3. Palette (no red/green: colour never says true/false)
Light: paper `#F6F1E7`, surface `#FFFDF8`, ink `#1B1A17`, muted `#5E574C`, **signature Core Amber `#D9822B`** (buttons, drill line; ink text on it = 6.6:1), slate `#1F3A4D`, sand `#E8DCC4`, link `#8A4B12`.
Dark: paper `#14110E`, surface `#1E1A16`, ink `#F2EBDD`, muted `#B3A998`, amber `#F0A04B`, slate-light `#8FB8D0`, sand `#3A3328`, link `#F0B070`.
All text pairs 7:1 or better.

## 4. Typography (self-hosted, OFL)
Headlines/quotes: **Fraunces** 600-700. UI/body: **Atkinson Hyperlegible** (built for low vision, good for a 75-year-old). Hashes: JetBrains Mono 13px.
Scale (mobile): h1 36/1.08, h2 24/1.2, body 18/1.55, quote 20/1.45 Fraunces, label 15 bold, small 14. Tap targets 52px min.

## 5. Home
```
[mark] Bedrock            Method
-----------------------------
 Doubt a story?
 Dig down to
 what it stands on.
 (18px: Paste a link or a WhatsApp
  forward. We read what it cites.)
 +-------------------------------+
 | Paste a link or message here  |
 |                               |
 +-------------------------------+
 [ Dig down  v ]  (full-width amber, 56px)
 -----------------------------
 ▒ We read the sources it cites
 ▒ We save a sealed copy
 ▒ You read the proof yourself
 No ads. No tracking. Not stored.
```
One box, not two: the server detects link vs text. Three strata rows replace the three-step explainer. Hero: **"Doubt a story? Dig down to what it stands on."** CTA: **"Dig down"**. Sub-line under box: "We show evidence. We never say true or false."

## 6. Trail page
```
 Bridge to close for repairs
 daily-example.com · 5 Mar 2026
 ┌ 3 of 3 claims found in a cited source ┐
 ── CLAIMS ─ each is a stratum ───────────
 ██ Found in a cited source
 ██ "We will close the bridge..."
 ██  ▸ The mayor told councillors: "We..."
 ██    Council report · open the page
 ▒▒ Only repeated in a copy
 ┄┄ Not found in the linked sources
 ── EARLIER COPY · OLDEST PAGE · SOURCES ─
 ── What we don't know ──────────────────
```
Summary becomes one sentence, not three stat boxes. The sources list is a vertical **core sample**: oldest at the bottom, each page a band.
**Claim labels (shape, not colour):**
- **Found in a cited source**: solid 8px slate `#1F3A4D` left bar, filled chip, the exact sentence in a sand `#E8DCC4` quote block with the matched words highlighted amber.
- **Only repeated in a copy**: diagonal-hatched 8px bar (echo), outlined chip; note: "Same words as the claim. That is an echo, not evidence."
- **Not found**: dashed 8px bar, dashed chip; note: "Not found in the linked sources. This does not mean it is false."
Distinguishable in greyscale and for colour-blind users.

## 7. Progress (20-40 s)
Meta refresh every 3 s. A cross-section: one band per stage, **"Reading the story / Following 4 links / Saving sealed copies / Comparing claims"**, a drill line descending. Live line: "Found: Council report (2 Feb)". The server marks only newly added bands with class `.new`, so the animation does not restart on each refresh; finished bands render static.

## 8. Motion (CSS only, zero JS needed)
- **The Dig:** new band slides from translateY(-14px) to 0 and fades in, 420 ms `cubic-bezier(.2,.8,.2,1)`, 140 ms stagger; drill line extends 600 ms ease-out.
- **Settle** (result): claim cards drop 12px into place, 360 ms, 90 ms stagger; matched-sentence amber highlight wipes in 500 ms. Total under 1.2 s.
- Buttons: 120 ms press scale .98.
- `prefers-reduced-motion`: no transform, no stagger; 1 ms opacity swap; drill line shown full length; progress is text plus static bands.

## 9. Voice
Plain, warm, short, no jargon ("fingerprinted" becomes "sealed copy"). Never "verified", "debunked", "fake". Labels exactly as briefed. Empty states: "Nothing to dig yet. Paste something above."

## 10. Sharing and entry
- **Link preview:** 1200x630 card: the strata stack for that trail, headline, and "3 of 3 claims found in a cited source" in plain words. No verdict colours.
- **Share button:** native `<a href="whatsapp://send?text=...">` plus a copy field; optional 1 KB same-origin JS for `navigator.share` (progressive).
- **WhatsApp/Android entry:** PWA manifest `share_target` (GET `/?q=`) so "Share to Bedrock" works from any app with no JS.
- **Browser button:** drag-to-bookmark "Dig this page" link (a plain `/?q=` URL redirect bookmarklet, no inline script on our site).

## Why mine beats the others
- **The minimalist/"calm Swiss" designer** will push grey type and whitespace. It is credible but forgettable: nobody screenshots it, and it reads as a tool for journalists, not a teenager.
- **The friendly/playful designer** will push mascots, rounded blobs and emoji labels. That makes serious doubt look like a game and cheapens trust; also unmemorable because every app does it.
- **The "verdict colours" designer** will use green, amber, red for the labels. That is a judgement by another name, breaks our hard principle, and fails for colour-blind users. My shapes (solid, hatched, dashed) carry meaning without colour.
- **The editorial/newspaper designer** will push serif-only broadsheet style. Looks trustworthy but intimidates ordinary users and gives no signature motion.
- **The "tech/dark terminal" designer** will push hash-forward, dark, monospace. Credible to nerds, hostile to a 75-year-old.
Mine alone has a name-derived mark, a signature colour, one memorable motion that doubles as honest progress feedback, and accessibility built into the labels.

# PRIYA, Round 1: "THE RECEIPT"

Thesis: a check is a behaviour, not a page. Win the first 5 seconds (one action), the reply-in-the-group-chat moment (the share card), and the entry points (share sheet, browser button). Every choice below has a metric.

## 1. Concept and name
Keep **Bedrock**. It is short, typeable, says "solid ground". Tagline: "Show me the source." The trail page is framed as a **receipt**: what was cited, what was found, what wasn't. Receipts are a familiar, non-judging object. Users forward receipts.

## 2. Logo
Blue tile, white top stratum with a tick, two fading strata beneath (a stone layer the claim rests on). See priya-logo.svg. Readable at 16px favicon: the tick-on-white block survives.

## 3. Palette
Light: bg #FBF7F0, surface #FFFFFF, ink #1B1A17, muted #5B5750, line #E4DED3, **CTA #1D4ED8** (white text, 7.1:1).
Dark: bg #14161A, surface #1D2026, ink #F2EFE9, muted #A9A59C, line #2E323A, CTA #8FB0FF (text #0B1430).
Exactly one saturated element per screen: the CTA.
Labels (never red, never "traffic light verdict"):
- Found: #14663A on #E6F4EA / dark #8DE0AC on #12301F
- Echo: #7A4A00 on #FFF1D6 / dark #F2C46B on #3A2A0C
- Not found: #3F4654 on #ECEFF3 / dark #C3CAD6 on #2A2F38

## 4. Typography
Atkinson Hyperlegible Next (self-hosted, OFL), one family, built for low vision. Body 18px/1.55 (never below 17). H1 34px/1.1 bold on phone, 52px desktop. Claim quotes 19px. Labels 15px semibold. Hashes: JetBrains Mono 13px. Tap targets 52px minimum.

## 5. Home
```
 Bedrock                 Method
 ----------------------------
 Doubt it? Check it.
 Paste a link or a forward. We
 show what it actually rests on.

 [ Paste a link or message...  ]
 [      Show me the source     ]   <- the ONLY button
  Nothing stored. No tracking.

 ----------------------------
 See an example (3 claims, 20s)
 How it works: 1 Paste 2 We follow
 its sources 3 You read the lines
```
One box (auto-detects URL vs forwarded text, no two-form choice). Paste auto-focuses; on mobile the keyboard opens a "Paste" chip. Hero H1: **"Doubt it? Check it."** CTA: **"Show me the source"**. Under it, one line: "Nothing is stored. No ads. No tracking."

## 6. Trail page (receipt)
```
 Bridge to close for repairs
 daily-example.com . 5 Mar
 ----------------------------
 THE RECEIPT
 3 claims checked
  [v] 3 found in a cited source
  [=] 0 only repeated in a copy
  [-] 0 not found
 [ Share this receipt ]  <- sole CTA
 ----------------------------
 Earlier copy exists (1 Mar) ->
 Oldest page: Council report 20 Feb
 ----------------------------
 "We will close the bridge..."
 [v] Found in a cited source
  | exact sentence, highlighted |
  Council report, para 4  Open
 ... (claims ordered: Not found
 first, since that is the doubt)
 Trail (collapsed) / What we don't know
```
Label = icon + words + tint, never colour alone: tick-in-square (found), two stacked lines (echo), dashed circle (not found). Not-found carries a fixed sub-line: "Not backed by the linked sources. That doesn't mean it's false." Summary counts replace the three stat cards.

## 7. Progress
Auto-refresh page shows a live checklist: "Fetching the story... Following 4 cited links... Saving copies... Matching quotes..." Each step ticks as the server reports it (meta refresh every 3s). Bar is honest (steps done/total). After 12s add: "Slow sites take longer. You can close this tab; the link works later." Bookmarkable URL. Metric: abandonment before 40s.

## 8. Motion
CSS only. Tick draw on completed step 250ms ease-out. Result reveal: summary fades up 12px over 300ms, claims stagger 60ms (max 5). Button press scale .98 over 100ms. Nothing loops. prefers-reduced-motion: all durations 0, no staggering, ticks appear static. No JS required; a 1.5KB same-origin script only adds the Web Share button and clipboard paste chip.

## 9. Voice
Plain, 8th-grade, second person. Never "fake", "debunk", "misleading".
Labels: **"Found in a cited source"**, **"Only repeated in a copy"**, **"Not found in the linked sources"**.
Error: "We couldn't open that page. It may block visitors."

## 10. Sharing and entry points
Share is the growth engine. OG title: "3 of 4 claims found in a source" ; description: "Bridge to close for repairs. 1 not found in the linked sources. See the lines yourself." (counts only, never a verdict). Share text pre-filled: "I checked this on Bedrock: [link]".
Share card 1200x630: left, the claim excerpt in 40px; right, three stacked chips with counts; bottom, logo plus domain. Must be legible at 300px wide in WhatsApp.
Entry points: Web Share Target (installable PWA: "Share to Bedrock" from any share sheet), bookmarklet and extension button "Check this page", `bedrock.example/?u=` prefill, paste-on-load.

## Metrics
Time-to-first-paste (target <5s), paste-to-submit rate, progress abandonment, receipt share rate (target 15%), share-link click-to-new-check rate (the loop), 75+ comprehension test: "What does Not found mean?" (>85% say "not confirmed, not false").

## Why mine beats the others
Expect: Dex pitching a bold editorial/newspaper look: pretty, but no one reads a masthead in 5 seconds and it signals "media", the thing doubters distrust. Ines will push calm minimalism and whitespace: elegant but it hides the single action and has no share loop. Kofi will push warmth, illustration, playfulness: delightful for teens, patronising for the 75-year-old, and it softens "Not found". Mara will push forensic rigor, dense evidence UI with hashes up top: credible to experts, bounce for the rest; I demote hashes to a collapsed trail. Tomas will push motion spectacle and animated tracing: costs weight, fights reduced-motion, and delays the result. Every one of those is a taste argument. Mine can be A/B tested against them, and it already borrows what works: receipts for credibility, ticks for delight, whitespace for calm.

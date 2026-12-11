# Bedrock: unified design spec (final)

Source of each area: concept, logo, palette, trail, voice = Tomás; type = Ines; home, sharing = Priya; progress, motion = Mara. Clashes are resolved in the last section.

## 1. Concept (Tomás, "The Record")
Name stays **Bedrock**. Tagline: **Evidence, not verdicts.** It looks like a registry: plain, permanent, no mascot, no illustration, no gradient, no emoji. State is carried by shape, border style and words, never by hue. Server-rendered HTML only.

## 2. Logo (Tomás)
`final/logo.svg`: navy square with three strata: solid bar = Found in a cited source; double-ruled bar with 45% fill = Only repeated in a copy; dashed outline bar = Not found in the linked sources. The claim icons in the trail use these same three shapes, in the same order. Wordmark "Bedrock", Atkinson Hyperlegible Next 700, 26px, always beside the mark. Favicon: the SVG itself, plus 32px PNG fallback.

## 3. Palette (Tomás). One hue; no red, green or amber anywhere.
| Token | Light | Dark |
|---|---|---|
| paper (page) | #FAFAF7 | #121519 |
| surface (cards) | #FFFFFF | #1A1E23 |
| ink | #1B1F24 | #E8EAEC |
| muted | #4A525B | #A9B0B8 |
| rule | #C9CDD2 | #353B42 |
| accent (links, buttons, Found mark, focus, top bar) | #0B3C6F | #8DB8E8 |
| note tint (quotes, earlier-copy box) | #EEF2F6 | #202730 |
Button text: #FFFFFF on light accent, #0B1A2E on dark accent. Follows `prefers-color-scheme`; no toggle. Focus ring 3px accent, 2px offset, on every interactive element.
Ines's concern is met by one rule: card borders are 2px `rule`-darkened to #8A9099 (light) / #5A626B (dark), not 1px hairlines; labels carry 3px borders in ink.

## 4. Type (Ines)
Self-hosted WOFF2, SIL OFL, all under `/fonts/`: `AtkinsonHyperlegibleNext-Regular.woff2` (400), `-Bold.woff2` (700), `SourceSerif4-Regular.woff2` (quotes only), `SourceCode-Regular.woff2` (hashes). `font-display: swap`; system sans fallback.
- Body 20px/1.55. Labels 20px bold, sentence case. H1 40px/1.15 bold. H2 28px bold. Quoted evidence Source Serif 4 22px/1.5. Hashes 16px mono, wrapped not truncated, shown only inside the collapsed Technical details; minimum text size 16px everywhere (saved times and small print included), no exceptions.
- Measure max 34em. Tap targets min 56px high.
- Spacing scale (px): 4, 8, 16, 24, 32, 48, 64. Page margin 16px phone, 24px desktop.
- Clash: Ines's black/white/blue headings are replaced by the palette above; Source Serif is not used for headings.

## 5. Home (Priya's layout, Tomás's words and colours)
```
[logo] Bedrock                   Method
--------------------------------------
See what a story stands on.        (H1)
Paste a link or a forwarded message.
+----------------------------------+
| Paste a link or a message here   |  auto-detect, no autofocus
|                                  |  (4-line textarea)
+----------------------------------+
[        Check the sources         ]  56px, full width
Nothing is stored. No ads. No tracking.
--------------------------------------
Try an example  ->  (a real saved trail)
How it works
1 We follow the links it cites.
2 We save a sealed copy of each page.
3 You read the passages yourself.
--------------------------------------
Method - Evidence, not verdicts
```
One box; the server decides link versus text; one button. The box is the first focusable element after a skip link and has a visible 20px label "Paste a link or a message". No autofocus, so the phone keyboard does not cover the headline or privacy line. Accent is the only saturated element.

## 6. Trail page (Tomás)
Order: title and source line; one-sentence summary (no tiles, no counts list, no sort by result); **Share row** (visible without scrolling at 390px; same wording as the foot); Earlier copy note box; Oldest dated page; **Claims in the story's own order**; Sources timeline; What we don't know; Technical details (collapsed `<details>`: hashes, saved times, trail ID); Share.
Summary wording: "We checked 3 claims. 3 are in a cited source." Cards: 2px border, 4px radius.
Claim labels (exact):
- Solid accent square + 6px solid left rule: **Found in a cited source**. Shows the exact sentence in the quote block, open by default, with a link "Read it in the saved page".
- Square filled 45% inside a double outline + double 6px rule: **Only repeated in a copy**. Line: "Same words, not new evidence."
- Hollow dashed square + dashed 6px rule: **Not found in the linked sources**. Fixed line: "Not found does not mean false."
All three are the same size, ink text, same weight; the claim text always sits above its label.

## 7. Progress (Mara)
Page title "Checking the sources". A four-line numbered ledger, server-reported, with `<meta http-equiv="refresh" content="3">` and a 4px accent bar along the top edge that steps with each stage (600ms linear). Lines:
1 **Reading the story** / 2 **Following its links** (n of N) / 3 **Saving sealed copies** / 4 **Matching quotes**. Done lines end "done". Live line under the ledger: "Found: Council report". Text: "Usually 20 to 40 seconds. You can leave this open." After 12 seconds: "Slow sites take longer."
Clash: Mara's "Saving dated copies" becomes "sealed copies" to match the voice.

## 8. Motion (Mara)
New ledger lines: 6px slide plus fade, 160ms ease-out, only on the line added since the last refresh (a `.new` class set by the server, so nothing replays). Top bar width 600ms linear. Label squares "stamp" once on result load: scale 1.15 to 1, 120ms, 60ms stagger, maximum five. Button press: translateY(1px), 80ms. Nothing loops. `prefers-reduced-motion: reduce`: all durations 0ms, no stagger, bar steps.

## 9. Voice (Tomás)
Reading age 9; short active sentences. Hero **See what a story stands on.** Primary button **Check the sources**. Pasted text uses the same button; its results page is titled "Where this text appears". Banned as verdicts, never in a label or headline: verified, debunked, fake, true, false, score, dig, receipt. The only permitted use of "false" is the fixed Not found line in section 6. Plain words: "sealed copy" (not fingerprinted), "technical details" (not hash). Error: "We could not open that page. Its claims are unchecked, not cleared."

## 10. Sharing (Priya)
- Trail URLs permanent and readable; "Saved until 10 January 2027." on the page.
- Share row directly under the summary sentence and repeated at the foot, same wording: **Copy link**, **Send on WhatsApp**, native share (optional own-domain JS). Neither is louder than the Check button. Pre-filled text: "I checked this on Bedrock:".
- Open Graph: title "3 of 4 claims found in a cited source"; description "Headline. 1 not found in the linked sources. See the lines yourself." Counts only, never a verdict. Card 1200x630, paper background, wordmark, serif headline, counts in words; must be readable at 300px wide. Clash: Priya's "Share this receipt" and Not-found-first ordering are not adopted; card text uses the locked "found in a cited source".
- Entry: PWA manifest `share_target` (GET `/?q=`), `?u=` prefill, drag-to-bookmark "Check with Bedrock" that sends the page address to `/?u=`.

## CSP and technical constraints
`Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`. No inline script, no inline `style=` attributes, no third-party resources, no tracking. Every page works with JavaScript off. The only script is one under 1 KB, same origin: Copy link and native share. All animation is CSS in the single stylesheet. Fonts total under 150 KB subset.

## Clashes resolved
1. Priya's home hero "Doubt it? Check it." and CTA "Show me the source" lose to the voice area (Tomás). Layout kept.
2. Priya's blue CTA #1D4ED8, label tints and Ines's green and amber are replaced by the Tomás palette.
3. Ines's 22px body and 56px targets: body 20px as she revised; 56px kept.
4. Mara's signal blue #0A3FD8 and caps labels are not used; motion timings and ledger structure are.
5. Priya's counts block is dropped from the trail but counts appear in the share card, in words.

## Changes in v2
1. Hashes and all small print are now 16px; minimum is 16px, no exceptions. Fixed.
2. Logo redrawn: solid, double-ruled 45% bar, dashed bar, matching the trail icons shape for shape. Fixed.
3. "False" is permitted only in the fixed line "Not found does not mean false."; the ban list is scoped to verdicts. Fixed.
4. Autofocus removed; visible label and skip link added. Fixed.
5. The phantom "Search this text" button is gone; pasted text uses "Check the sources" and a results page titled "Where this text appears". Fixed.
6. Share title is now "3 of 4 claims found in a cited source". Fixed.
7. Share row moved under the summary and repeated at the foot. Fixed.

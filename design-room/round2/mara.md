# MARA, Round 2

## Attacks
**Kofi.** Pebble is the flaw, and it is not subtle. A smiling stone that "wiggles" beside "Not found" turns a serious doubt into a bedtime story, and "Let's check it together" has Bedrock speaking as a character, not showing a record. Your sage/sky/sand pills are tinted traffic lights: sage-on-top still reads "good". A mascot also dates in two years and cannot be a favicon at 16px without becoming a blob.

**Dex.** Amber, Fraunces, a drill-line illustration and a "Dig" animation: it is a theme park ride on top of a documents tool. Fraunces has a wobbly optical personality that fights the quoted evidence it should frame. Rounded tile logo, three decorative colours (sand, slate, amber) plus a fourth for links: that is four signal colours, so the colour stops meaning anything.

**Ines.** Right about legibility, wrong about everything else. Green #005A1E and amber #6B3F00 for Found and Echo bring back the traffic light the brief forbids; you rely on border shape in fine print yet colour the text anyway. 22px body and one-sentence-per-screen pushes the sources, the heart of the product, behind a "Technical details" button, which hides evidence from the sceptic. And an all-grey "Not found" has no presence.

**Priya.** Her receipt framing and counts-first summary list "3 found / 0 echo / 0 not found" is a scoreboard: tallies invite readers to add up a grade, which is a bias score by arithmetic. Ordering "Not found" first foregrounds doubt and makes the page accusatory. "Doubt it? Check it." is a slogan, and a metrics section is not a design.

**Tomás.** Closest to me, so the sharpest: navy on off-white with Source Serif UI is merely a council website. No signal colour means nothing leads the eye to the Found sentence, the one thing users need. His half-filled square for Echo is illegible at 15px, and a logo that is also the legend means the mark carries three glyphs that vanish at favicon size.

## What I'll steal
- **One auto-detecting box** (Priya, Tomás, Kofi, Ines all converged). My disclosure for pasted text is an extra decision for a worried grandparent. Conceded.
- **Atkinson Hyperlegible** (Ines, Priya, Dex): measurably better for low vision than Public Sans, and body at 20px. Conceded for body and UI; I keep a heavy grotesque only for headlines.
- **Sentence-case labels** (Ines): my caps labels read as shouting to a 75-year-old.
- **"Technical details" fold for hashes and trail numbers** (Ines): sources stay visible, jargon folds away.
- **Live status line in progress, "Found: Council report"** (Dex): honest, text-only, rewarding.
- **Web Share Target and counts-only share card legible at 300px** (Priya): it is the growth loop; I had it too weakly.

## Revised position
1. **Concept/name:** "The Record". Keep Bedrock. No mascot, no illustration.
2. **Logo:** unchanged (black square, three white strata, bottom blue #0A3FD8). It works at 16px.
3. **Palette:** light paper #F6F4EE, ink #111, secondary #4A4A4A, hairline #CFCBC0, signal #0A3FD8. Dark ground #0E0E0E, ink #F2F0EA, secondary #B0ACA2, signal #8BA6FF (raised for 7:1). One colour only.
4. **Type:** Atkinson Hyperlegible 400/700 for body and UI, 20px/30 body (up from 18); headings Public Sans 800 at 40/44; Source Serif 4 20px for quoted passages; Plex Mono 13px for hashes. Never below 16px.
5. **Home:** one auto-detect box, 56px, 2px ink border. H1 "Check what a story stands on." Button "Show me the evidence". Privacy line directly under: "Nothing stored. No ads. No tracking. We never say true or false." Three-step strip and one example trail below.
6. **Trail:** one-sentence summary (no counts list, no tiles), then earlier copy, claims, sources in a timeline, "What we don't know" at claim weight, hashes behind "Technical details". Claim marks: solid blue square "Found in a cited source" with a 4px blue-ruled serif quote; hollow square "Only repeated in a copy" with a dashed rule and note "Same words, not evidence."; dotted square "Not found in the linked sources" with "Not necessarily false." All 15px bold sentence case, equal weight, ink coloured.
7. **Progress:** four-line ledger plus 4px top bar; live line "Found: Council report"; meta refresh 3s; text "Usually 20 to 40 seconds. You can leave this open."
8. **Motion:** ledger lines 160ms ease-out slide 6px; bar 600ms linear; label squares stamp 120ms, 60ms stagger; button press 80ms. Reduced-motion: none of it. No JS required.
9. **Voice:** labels as in 6; CTA "Show me the evidence"; text variant "Find where it appears"; error "We couldn't open this page. Its claims are unchecked, not cleared." Banned: verified, debunked, fake, true, false, score.
10. **Sharing:** 1200x630 card, paper ground, headline 72px, three label marks with counts in a row, readable at 300px. Web Share Target in manifest, WhatsApp and mailto links without JS, one same-origin script for native share, bookmarklet "Check with Bedrock".

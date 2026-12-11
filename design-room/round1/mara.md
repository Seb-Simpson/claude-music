# MARA: "The Record" (Bedrock, kept)

Evidence layers, drawn as strata: three white rules over one blue rule. The blue one is bedrock. Credibility is typography and grid, not charm. Keep the name: it is short, plain, and means "the thing you stand on".

## 1. Concept
A newspaper's corrections page, made usable. Black on paper, one signal colour, a 4-column grid (mobile 16px margins, 8px baseline). No cards, no shadows, no rounded corners, no illustrations, no emoji. Rules (1px/3px lines) do the work boxes do elsewhere.

## 2. Logo
`mara-logo.svg`: black square, three white strata rules, the bottom one signal blue. Wordmark "Bedrock" in Public Sans 700, tracking -0.01em.

## 3. Palette (ONE signal colour)
Light: paper #F6F4EE, ink #111111, secondary text #555555, rule #111 / hairline #CFCBC0, signal #0A3FD8 (links, focus, the Found mark, primary button).
Dark: ground #0E0E0E, ink #F2F0EA, secondary #A09C92, hairline #333, signal #7C9BFF.
No red, no green: those say right/wrong. Label meaning is carried by shape and words, never hue (colour-blind and 75-year-old safe). Contrast: ink/paper 17:1, signal/paper 7.6:1.

## 4. Type
Public Sans (UI, headlines), Source Serif 4 (quoted source passages: the evidence is set like a printed quotation), IBM Plex Mono (hashes). All self-hosted, SIL OFL, WOFF2 subset, ~90 KB total.
Scale (mobile / desktop): H1 40/48 and 64/68 bold, H2 24/30, body 18/28 (never below 18), labels 14/18 caps +0.06em semi-bold, mono 13/18. Max measure 62ch.

## 5. Home
```
[■ Bedrock]                    Method
────────────────────────────────────
Check what a story
stands on.                     (H1 40px)

Paste the link or the forward.
We read the sources it cites and
show you the sentence, or its absence.
┌──────────────────────────────────┐
│ https://                         │  56px tall, 2px ink border
└──────────────────────────────────┘
[ Show me the evidence → ]   full-width, signal blue, 56px
────────────────────────────────────
Got a WhatsApp forward instead?  Paste text ▸
────────────────────────────────────
HOW IT READS          (3 numbered columns, rules between)
1 We follow the links.  2 We save a dated copy.
3 You read the sentence.
────────────────────────────────────
NOT A VERDICT. NO ADS. NO TRACKING. Text you paste is discarded.
```
Link box first; text box collapses into a disclosure (native <details>, no JS). One decision per screen.

## 6. Trail page
```
TRAIL 3t9H · saved 11 Dec 2026
Bridge to close for repairs          (H1)
daily-example.com · published 5 Mar 2026
════════════════════════════════════   3px rule
3 claims · 3 in a cited source · 2 likely primary
────────────────────────────────────
EARLIER COPY  Local blog, 1 Mar, predates this story. Open ▸
────────────────────────────────────
CLAIMS
01 "We will close the bridge for six weeks,"
   ■ FOUND IN A CITED SOURCE
   │ The mayor told councillors: "We will close...   (serif)
   │ Council report: Bridge repairs ▸  see in saved copy
────────────────────────────────────
02 ... □ ONLY REPEATED IN A COPY ...
03 ... ◌ NOT FOUND IN THE LINKED SOURCES
   Not backed by what this story links to. This is not a ruling that it is false.
────────────────────────────────────
THE SOURCES (timeline, oldest first, vertical rule + dots)
WHAT WE DON'T KNOW  (plain bullet list, same weight as claims)
[Share this trail]  [Copy link]  [Save a copy as PDF]
```
Claim labels, all same size, same ink colour:
- ■ solid signal-blue square + "Found in a cited source"; evidence quote set with a 4px blue left rule.
- □ hollow ink square + "Only repeated in a copy"; quote with 4px ink left rule, hatched? no: dashed 2px.
- ◌ dotted-outline square + "Not found in the linked sources"; no quote; italic helper line "Not backed by the linked sources. Not necessarily false."
Equal visual weight: Not found is never red, never louder.

## 7. Progress
Page title "Tracing…". A numbered ledger that fills line by line from the server's status: "1 Reading the story ✓ / 2 Following 5 links (3 of 5) / 3 Saving dated copies / 4 Matching quotes". Text only, plus a 4px blue bar growing along the top edge. Meta-refresh every 3 s. Line reads "Usually 20 to 40 seconds. You can leave this tab open; the link is yours." No spinner, no fake percent.

## 8. Motion
Almost none, deliberately. New ledger lines fade/slide 6px, 160ms ease-out. Top bar width transition 600ms linear. Label squares "stamp" once on result load: scale 1.15→1, 120ms, staggered 60ms. Button press: translateY(1px), 80ms. prefers-reduced-motion: all of the above off; ledger just appears. Zero JS required.

## 9. Voice
Short declaratives, 6th-grade reading level, never "we think". Headline: "Check what a story stands on." CTA: "Show me the evidence". Text CTA: "Find where it appears". Labels exactly as in §6. Empty/error: "We couldn't open this page. Its claims are unchecked, not cleared." Never use true, false, fake, debunk, verified.

## 10. Sharing
Share card 1200x630: paper ground, 3px top rule, title in Public Sans 700 72px, below it three counts in a row ("3 found · 0 repeated · 0 not found" with their marks), URL in mono. No score, no badge. OG/Twitter tags server-rendered; og:title = "Trail: [headline]", description "What this story stands on: 3 of 3 claims found in a cited source." Native <a href="whatsapp://send?text=..."> and mailto: buttons (no JS). Web Share via one 12-line same-origin script, progressive enhancement only. Bookmarklet "Check with Bedrock" (link, drag to bar) plus a Web Share Target manifest so Android's share sheet sends a link straight in. Browser extension later.

## Why mine beats the others
Expect the "warm and friendly" camp (rounded cards, pastel, mascot, soft green/amber/red chips). Traffic-light chips are verdicts by colour: Not found in red reads as "false", breaking our first principle, and fails for colour-blind users. A mascot makes a truth tool look like a toy. Expect the "editorial magazine" camp (big serif display, cream, ornaments): pretty, but long text at display sizes hurts a 75-year-old on a phone. Expect the "dark techno/forensic" camp (neon, monospace everywhere, scanning animations): that looks like surveillance and a hacker tool, and fake progress theatre is dishonest. Expect the "playful gamified" camp (confetti, scores, badges): scores are bias scores in disguise. Mine is the only direction where the label meaning survives greyscale, the design cannot judge because it has no emotional colour, it loads in a few KB, and it works with zero JS. Credibility is earned by restraint.

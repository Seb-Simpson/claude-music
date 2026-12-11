# KOFI, Round 1: "Bedrock, with Pebble"

People adopt what they like. A fact-checker nobody opens checks nothing. So Bedrock gets a friend, not a lab coat.

## 1. Concept and name
Keep the name **Bedrock** (solid, ownable, already trusted). Add a mascot, **Pebble**, a small stone with a smile who "follows the trail" for you. Tagline: **"Check it before you share it."** Pebble never judges; it points, with a wiggle.

## 2. Logo
`kofi-logo.svg`: cream pebble with two eyes and a gentle smile on an amber rounded square, a dotted trail underneath. Reads at 16px as a face in a stone. Wordmark: "Bedrock" in Nunito 800, Pebble to the left.

## 3. Palette
Light: bg warm cream `#FFF8EC`, card `#FFFFFF`, ink `#2B1D12`, muted `#6B5846`, brand amber `#FFB547`, CTA `#E8590C` (text on it `#fff`, 4.6:1), focus ring `#1D4ED8`.
Dark: bg `#1E1610`, card `#2A2018`, ink `#FFF3E0`, muted `#C9B8A3`, amber `#FFC46B`, CTA `#FF8A3D` with ink `#1E1610`.
Labels (never red, never green-vs-red verdict colours):
- Found: sage `#DDF2E3` / text `#14532D` (dark: `#1F3A2A` / `#A7E8BF`)
- Echo: sky `#DDEBFF` / `#1E3A8A` (dark: `#20304F` / `#B7D3FF`)
- Not found: sand `#F1E7D8` / `#5C4631` (dark: `#3A2F24` / `#E6D3BC`)
Colour is never the only signal: each has an icon and words.

## 4. Typography
Nunito (OFL, self-hosted woff2, ~40 KB subset) for headings 800 and body 500. Source Serif 4 only for quoted passages, so evidence looks like "the real text". Mobile scale: H1 34/38, H2 24/30, body 18/28 (older eyes), label 15/20 bold, mono hash 13. Corner radius 20px cards, 999px pills.

## 5. Home
```
[Pebble] Bedrock            Method
-----------------------------------
 Got a link or a forward
 you're not sure about?
 Pebble will follow the trail.

 +-----------------------------+
 | Paste a link or a message   |
 | (big, 5-line friendly box)  |
 +-----------------------------+
 [ Follow the trail  -> ]  (full width, 56px)
 No account. No ads. Not stored.

 How it works: (1) Paste (2) Pebble reads the sources (3) You see the proof
 Try an example: [bridge story]
 Add to your browser: [Bedrock button]
```
One box, auto-detects link versus text; no two-form decision for grandma. Privacy line sits right under the button, in a lock pill.

## 6. Trail page
```
[<] Bridge to close for repairs
 Pebble followed 3 pages. 3 of 3 claims are in a source.
 [Share this trail]  [Save a copy]
 -- Earlier copy: "Local blog posted this first (Mar 1)" --
 CLAIMS (cards, one per claim)
 | "We will close the bridge..."   |
 | (v) Found in a cited source     |
 |  > the exact sentence, serif,   |
 |    highlighted yellow #FFE58A   |
 |  Council report - open page     |
 THE TRAIL (a vertical dotted path, a stop per page, oldest at the top, "start" flag)
 WHAT WE DON'T KNOW (soft blue box, Pebble shrugging)
```
Summary sits above the fold as a sentence, not stat boxes. Evidence is always one tap deep, open by default for "Found".

## Claim labels
- Pill with icon: check-in-circle **"Found in a cited source"**
- Two-arrows echo icon **"Only repeated in a copy"** plus line: "Same words, but not new evidence."
- Open-circle **"Not found"** plus line: "The linked sources don't back this up. That doesn't mean it's false."

## 7. Progress
Pebble rolls along a dotted path with stops that tick off live: "Reading your link", "Following what it cites", "Saving copies", "Finding the oldest page". Meta refresh every 3s, no JS needed. Real step text from the server; a copy line rotates per page load ("Good things take 30 seconds"). Honest elapsed hint: "Usually 20 to 40 seconds."

## 8. Motion
Pebble blinks every 4s (CSS, 120ms). Rolling: 1.6s linear loop. Button press: scale .97, 90ms. Cards enter: translateY 12px to 0, 260ms ease-out, 60ms stagger. Label pill pops 180ms overshoot cubic-bezier(.34,1.56,.64,1). `prefers-reduced-motion`: everything static, Pebble sits still, steps just tick. Zero JS required.

## 9. Voice
H1: **"Not sure about that story? Let's check it together."** CTA: **"Follow the trail"**. Error: "Hmm, I couldn't open that one. Want to try another link?" Warm, first-person plural, plain words (no "provenance", say "where it came from"). Never "debunk", "verdict", "fake".

## 10. Sharing
Share card (1200x630): Pebble, headline of the story, "3 of 3 claims found in a source", mini label pills, amber frame. Wording is neutral ("Here's the evidence trail"), so a sharer cannot weaponise it as "FAKE". WhatsApp button uses navigator.share, with copy-link fallback (about 15 lines of same-origin JS, optional). Browser button: bookmarklet-free "Check with Bedrock" extension/context-menu and an iOS/Android share-sheet target via PWA manifest. Forwarded WhatsApp message to Pebble: share target posts the text to the paste box.

## Why mine beats the others
- **The "Institutional" designer** (serif, newsprint, navy) will say warmth undermines credibility. Wrong: the Bedrock audience is the 16-year-old and the 75-year-old forwarding Facebook posts, who bounce from anything that feels like a court filing. Trust comes from showing the sentence, which my design does bigger and more clearly than a newspaper mock.
- **The "Minimalist/Utility" designer** will strip it to one box and a monospace font. Looks smart, converts nobody, and a text-only home has no shareable identity or memory.
- **The "Data/Dashboard" designer** will push scores, meters and big green-red badges. That breaks the no-verdict rule; my labels use non-verdict colours and say "not false" out loud.
- **The "Bold/Brutalist" designer** will go loud and neon. Great for a screenshot, bad for a worried parent at 11pm.
- **The "Editorial/Magazine" designer** will lead with long explainer text. Phones, thumbs and anxiety want one box, one button.
Pebble gives Bedrock a face people recall, tell friends about, and trust because it is gentle, and the evidence stays honest.

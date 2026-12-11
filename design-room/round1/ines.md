# INES: "BIG PRINT" (keep the name Bedrock)

One screen, one job, plain words. If a 75-year-old on a cracked budget phone cannot finish in one try, it failed. Brand is vanity; legibility is trust.

## 1. Concept and name
Keep **Bedrock**. It is a real word, spelled the way it sounds, and it means "the solid thing underneath". Tagline in plain words: "Check where a story comes from." Design idea: a printed page, not an app. Big type, flat colour, nothing decorative.

## 2. Logo
Three stacked white bars (layers of sources) on near-black, bottom bar amber (the ground). Always shown beside the word "Bedrock" in text, never alone. See ines-logo.svg (under 1 KB).

## 3. Palette (contrast on its own background)
Light: bg #FFFFFF, ink #0A0A0A (19.8:1), link and buttons #0033CC (9.0:1; button text white 9.0:1), Found #005A1E (8.5:1), Echo #6B3F00 (9.0:1), Not found ink #222222 (16:1) on #F2F2F2.
Dark: bg #0B0B0B, ink #FFFFFF (19.7:1), link #8FB4FF (9.5:1), Found #7DDC9A (about 12:1), Echo #FFC266 (about 12:1), Not found #EDEDED on #1E1E1E.
Every pair is above 7:1 (AAA). Labels never rely on colour: each has a word AND a distinct border shape. Dark follows the system setting; no toggle needed.

## 4. Typography
**Atkinson Hyperlegible** (open licence, built for low vision), self-hosted, WOFF2 400/700 only. Body 22px/1.55, never below 20px. Labels 20px bold. H1 40px/1.15 bold. H2 28px bold. Line length max 34em. Tap targets at least 56px tall. Sentence case, no all-caps, no italics, no light weights. Quotes in plain 22px with a 6px left bar.

## 5. Home
```
Bedrock                    [ Method ]
--------------------------------------
Check where a story
comes from.

Paste the link below. We open the
pages it points to and show you
the exact sentences.

Step 1: Paste the link
[______________________________]
[   CHECK THIS STORY   ] 56px high

Got a message, not a link?
[ Paste the message instead ]
--------------------------------------
We save nothing about you. No ads.
No tracking. We never say true or false.
```
One primary action. The paste-text box lives on its own page behind the second link, so the home screen has one box. A big "Paste" button uses the browser's own paste prompt (tiny same-origin JS, optional; the form works without it).

## 6. Trail page
```
< Back                      Bedrock
--------------------------------------
Bridge to close for repairs
daily-example.com, 5 March 2026
--------------------------------------
THE SHORT VERSION (22px, plain)
3 of 3 claims match a page we saved.
There is an older copy of this story.
--------------------------------------
Claim 1 of 3
"We will close the bridge for six weeks."
+--[ FOUND IN A CITED SOURCE ]--------+
| The page says: "We will close ..."  |
| Council report  [Read the page]     |
+-------------------------------------+
--------------------------------------
What we don't know
 - One page could not be opened.
```
Order: short version, claims, older copy, oldest page, sources, what we don't know. Counts become one sentence, not tiles. The URL, hashes and "trail #1" jargon move behind a "Technical details" button.

**Claim labels** (full-width bar above each claim, 20px bold, 3px border):
- **Found in a cited source**: solid 3px border, green text, tick word "Found". Shows the exact sentence.
- **Only repeated in a copy**: dashed 3px border, amber text. Subline: "Another page says the same words. That is not proof."
- **Not found**: dotted 3px border, neutral grey, no red. Subline: "We could not find this in the linked pages. That does not mean it is false."

## 7. Progress page
Plain text, big: "Reading the story. This takes about 30 seconds." Then a numbered list of 4 steps with the current one in bold: "1 Opening the story. 2 Following its links. 3 Saving copies. 4 Matching quotes." A flat 16px progress bar driven by the refresh count (no animation). Under it: "Do not close this page. You can leave it open and come back." Page refreshes every 4 s; the title tag shows the step for screen readers.

## 8. Motion
Almost none. No page transitions, no parallax, no spinners. Only: button press darkens in 80ms, focus ring 4px instantly. Progress bar width steps, no easing. With prefers-reduced-motion nothing changes, because there is nothing to remove.

## 9. Voice
Reading age 9. Short sentences, active voice, no "provenance", "fingerprint", "trace", "snapshot". 
- Hero: **"Check where a story comes from."**
- Button: **"Check this story"**; second: **"Check a message instead"**.
- Labels exactly as above. Never "verified", "debunked", "fake".
- Errors: "We could not open that page. Try the link again."

## 10. Sharing
Share button says "Send this check" and uses the phone's native share sheet (works as a plain link without JS). Link preview (og:image 1200x630, black on white, 64px type): "Bridge to close for repairs: 3 of 3 claims found in a cited source." Text counts only, no colour-coded judgement. Browser button: a plain bookmark "Check with Bedrock" (a link to /?url=), and a Share-target entry so Android users can share straight into Bedrock. Link expires date written in words: "Saved until 10 January 2027."

## Why mine beats the others
- **The "calm editorial" designer** will push a serif, a warm paper palette and subtle fades. Grey-brown on cream at 14px fails the 75-year-old, and a fade delays the one thing she came for.
- **The "friendly playful" designer** will push mascots, rounded pastel chips and bouncy micro-animation. Pastels fall below 4.5:1 on a cracked, dim screen, and playfulness reads as not taking a WhatsApp scare seriously.
- **The "data dashboard" designer** will keep stat tiles, hashes, timelines and colour-coded confidence. That is a verdict in costume, and it overwhelms low-literacy readers. I demote it behind one button.
- **The "icon-led, minimal" designer** will replace words with glyphs. Icons are guessed; words are read. Our label shapes plus words work in greyscale and with a screen reader.
- **The "brand-forward" designer** will spend the hero on a big illustration. Phones show 600px of screen: mine spends all of it on the headline and the box.
Beautiful on a designer's retina laptop is easy. Mine works at arm's length, in sunlight, on a 2019 budget phone, for everyone. That is the test.

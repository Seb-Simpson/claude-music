# TOMÁS, Round 1: "Bedrock: The Record"

Boring is trustworthy. Bedrock should look like a land registry or a library catalogue: permanent, plain, legible at 75. No gradients, mascots, glow, or hue that reads as a verdict.

## 1. Concept and name
Keep **Bedrock**. It already means "the layer under the story". Tagline: *Evidence, not verdicts.* Design metaphor: strata. Every claim sits on a layer you can dig down to.

## 2. Logo
Navy square with three stacked layers: solid bar (found), dashed outline (not found), faint bar (echo). The same three marks double as the claim icons, so the logo teaches the system. See tomas-logo.svg. Wordmark "Bedrock" in Source Serif 4 Semibold 24px.

## 3. Palette (one hue, no red/green)
Light: paper #FAFAF7, surface #FFFFFF, ink #1B1F24, muted #4A525B (7.9:1), rule #C9CDD2, accent/link/button #0B3C6F (11:1), note tint #EEF2F6.
Dark: paper #121519, surface #1A1E23, ink #E8EAEC, muted #A9B0B8, rule #353B42, accent #8DB8E8, note tint #202730.
Label state is carried by shape, border style and words, never by colour. Colour-blind and greyscale safe by construction. Respect prefers-color-scheme; no toggle needed.

## 4. Typography (self-hosted, OFL)
Headings and quoted passages: Source Serif 4. UI and body: Source Sans 3. Hashes: Source Code Pro 14px.
Body 18/1.55 (never below 16). H1 32/1.15 phone, 44 desktop. H2 22. Labels 15 semibold, caps off. Tap targets 48px. Measure max 38rem.

## 5. Home
```
Bedrock                  Method
-----------------------------------
See what a story stands on.
Paste a link or a forwarded message.
We read the sources it cites and
show you the exact passages.

[ Paste a link or message here    ]
[ (one box, auto-detects)         ]
[  Check the sources  ]
Nothing is stored. No account.
-----------------------------------
How it works (3 numbered steps)
 1 We follow the links   2 We save
 fingerprinted copies   3 You read
 the passages
Example trail (static, real layout)
-----------------------------------
Method - Privacy - Evidence not verdicts
```
One box, not two: the app detects link versus text. Fewer decisions for a worried grandparent.

## 6. Trail page
```
Bridge to close for repairs
daily-example.com - published 5 Mar 2026
SUMMARY (plain sentences, not tiles):
 3 claims checked. 3 have a passage.
 2 likely primary sources. 1 page unread.
-----------------------------------
EARLIER COPY  (note box, tint, rule left)
OLDEST DATED PAGE
-----------------------------------
CLAIMS
 ■ Found in a cited source
   "We will close the bridge..."
   | exact sentence (serif, tint)
   Council report - trail #1
 ◧ Only repeated in a copy
 ▭ Not found in the linked sources
   (dashed border) Not found is not
   the same as false.
-----------------------------------
THE TRAIL  /  WHAT WE DON'T KNOW
```
Claim cards: 1px #C9CDD2 border, 4px radius. Found: solid navy square icon, solid 3px left rule. Echo: half-filled icon, double rule. Not found: hollow icon, dashed border, with the sentence "Not backed by the linked sources. This does not mean it is false." Sentence quoted is always shown above the label. Translate "stat tiles" into one sentence of text: tiles look like a dashboard score.

## 7. Progress
Plain numbered checklist, auto-refresh via meta refresh every 3 s: "1 Reading the page - done / 2 Following 4 cited links - in progress / 3 Saving copies / 4 Matching quotes". Text status only, plus "This usually takes under 40 seconds. You can leave this page open." A static thin bar is optional; no spinner theatre.

## 8. Motion
Almost none. Link and button hover colour 120ms. Page-to-page is a normal load. Progress list rows fade from 60% to 100% opacity in 200ms as they complete. Under prefers-reduced-motion: all transitions 0ms. No JavaScript required; a single 1 KB own-domain script only for "Copy link".

## 9. Voice
Hero: **See what a story stands on.** CTA: **Check the sources.** Secondary: **Search this text.**
Labels (exact): **Found in a cited source** / **Only repeated in a copy** / **Not found in the linked sources**. Helper under the third: "Not found does not mean false." Never use: verified, debunked, fake, true, false, score. Plain sentences, 8th-grade reading level, no exclamation marks.

## 10. Sharing
Trail URL is permanent, readable and says what it is. Open Graph card 1200x630: paper background, wordmark, the article headline in serif, then one line: "3 claims checked: 3 found in a cited source, 0 not found." Counts of each label as three icons, no colour verdicts. Browser button: a plain bookmarklet and a "Share to Bedrock" web-share-target entry in the manifest, so WhatsApp's share sheet can send a message straight in. Share button copies the link; no social buttons, no trackers.

## Why mine beats the others
Expect a **warm friendly one** (Mara-type) with illustrations, rounded blobs and a mascot: it tells a 75-year-old nothing and tells a sceptic "marketing". Expect a **bold/dark editorial** one with huge type and animated reveals: it competes with the evidence and is slow on phones. Expect a **traffic-light/semantic colour** one: it is a verdict in disguise, breaks the core principle, and fails for colour-blind users. Expect a **motion-heavy progress** one with a live graph of sources: delightful once, and 25 seconds of CSS theatre that someone has to maintain and that fails reduced-motion users. Expect a **tool-y dashboard** with stat tiles: it makes counts look like scores.
Mine is the only one where the design itself obeys "no verdicts": state is in shape and words, colour is a single navy, and the logo is the legend. Familiar patterns mean a first-time user trusts it in two seconds, and it will still look right in ten years.

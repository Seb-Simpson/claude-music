# INES, Round 2

## Attacks
**Dex (Strata).** Your Dig animation is a 420ms slide with 140ms stagger on a page people wait 30 seconds for, and the "dig" metaphor is a game, not a check. "Dig down" is a jargon button: a 75-year-old does not know it means "check". Amber `#D9822B` with ink at 6.6:1 is also the weakest contrast in the room, and Fraunces at 18px on a cracked screen thins out.

**Kofi (Pebble).** A blinking mascot, looping spinner, pop-overshoot pills and 12px card entrances is a toy in front of a person who just got a scary forward. Your own CTA is 4.6:1 white on orange, below AAA, and "Let's check it together" is cute copy that makes the screen longer. "Follow the trail" is a metaphor, not an instruction.

**Mara (The Record).** Smartest rival, but 14px capitalised, letter-spaced labels are exactly what low-vision users cannot read, and the labels are the product. Signal blue as the Found colour makes all three labels the same hue, so the only difference is a tiny square. Shape alone at 14px is not enough.

**Priya (The Receipt).** Optimising "the first 5 seconds" with metrics is right, but 15px semibold labels and 17px minimum body undercut it. "Doubt it? Check it." is a slogan with an unclear object, and "Show me the source" promises a source for every story, which Bedrock cannot guarantee.

**Tomas (The Record, navy).** Closest to me and best on honesty, but 16px floor, 15px labels, 48px taps and a 1px #C9CDD2 border (about 1.6:1 against the page) mean the card edges vanish outdoors. Navy-only means no colour help at all for people who do use colour.

## What I'll steal
- **One box that detects link vs text (Priya, Kofi, Dex).** Better than my two-door home. One field, one button, fewer decisions; the server decides. I was wrong to hide the text route.
- **Source Serif 4 for quoted passages (Mara, Kofi).** Evidence set like a printed quotation helps people see "this is the real text". I take it for quotes only, at 22px.
- **Not-found sub-line fixed and always shown (Priya, Tomas).** Same as mine, but "Not found in the linked sources" (Tomas) is more precise than my wording, so I adopt it.
- **Atkinson Hyperlegible Next (Priya).** Newer, more weights, same purpose.
- **Permanent readable trail URLs and own-domain 1 KB JS limit (Tomas).** Sensible and cheap.

## Revised position
1. **Concept/name:** Bedrock, "Big Print". Tagline "Check where a story comes from." Unchanged.
2. **Logo:** unchanged; ines-logo.svg from round 1 stands. Wordmark always beside it.
3. **Palette:** Light bg #FFFFFF, ink #0A0A0A (19.8:1), action #0033CC (9.0:1), Found #005A1E (8.5:1), Echo #6B3F00 (9.0:1), Not found #222222 on #F2F2F2. Dark bg #0B0B0B, ink #FFFFFF, action #8FB4FF, Found #7DDC9A, Echo #FFC266. Borders 3px #0A0A0A, never hairlines.
4. **Type:** Atkinson Hyperlegible Next 400/700. Body 20px/1.55 (down from 22 so more fits on a phone), labels 20px bold, H1 40px, H2 28px, quotes Source Serif 4 22px. Taps 56px.
5. **Home:** ONE box, auto-detect. H1 "Check where a story comes from." Box label "Paste a link or a message". Button "Check this story". Privacy line under: "Nothing saved about you. No ads. No tracking."
6. **Trail:** short version sentence first, then claims, then older copy, oldest page, "What we don't know", sources. Hashes behind "Technical details". Labels, full-width bars with words: "Found in a cited source" (solid border), "Only repeated in a copy" (dashed), "Not found in the linked sources" (dotted) plus "That does not mean it is false." Found evidence is open by default; the other two show their sub-line.
7. **Progress:** four numbered steps, current in bold: "Opening the story / Following its links / Saving copies / Matching quotes". Stepped 16px bar, refresh every 3s (Dex's rate, faster feedback), plus "About 30 seconds. Keep this page open."
8. **Motion:** none beyond button press darken 80ms and instant 4px focus ring. Reduced-motion needs no override.
9. **Voice:** Reading age 9. Hero "Check where a story comes from." CTA "Check this story". Never "dig", "trail", "receipt" in buttons. Errors: "We could not open that page. Try the link again."
10. **Sharing:** "Send this check" via native share sheet; Android share-target into the one box; bookmark "Check with Bedrock". OG card 1200x630, white, 64px black type: headline plus "3 claims checked. 3 found in a cited source." Readable URL like /check/bridge-to-close-for-repairs. "Saved until 10 January 2027."

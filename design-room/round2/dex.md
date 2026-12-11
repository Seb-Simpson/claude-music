# DEX, Round 2

## Attacks
**Ines (Big Print).** Right about legibility, wrong about everything else. Her design has no memory: a white page, blue button and a progress bar that "steps" is every government form ever. And her labels use green and amber text, which drifts back toward verdict hues, plus "CHECK THIS STORY" in caps is a command to a frightened person. Nobody screenshots it or tells a friend.

**Kofi (Pebble).** A smiling stone is the sharpest risk in the room. A mascot that "wiggles" at a claim that is Not found is a face reacting to the claim, which is judging by expression. It also fights credibility: a parent checking a scam message does not want a cartoon. His sage, sky and sand tints are distinguishable only by hue, so the labels fail in greyscale.

**Mara (The Record).** Her restraint is real, but "no emotional colour, almost no motion" means nothing to remember. Newspaper-corrections styling reads as "media", the very thing doubters distrust, and caps labels with 0.06em tracking are hard for a 75-year-old. Her 40px H1 and cramped rules are also colder than the user's mood.

**Priya (The Receipt).** The framework is the best in the room, but "Doubt it? Check it." tells the user to check a thing, and ordering claims with Not found first puts the doubt in the spotlight, which is exactly a verdict by position. Her blue CTA is stock-SaaS blue, and a counts block like "0 not found" in a ticked list looks like a scorecard.

**Tomas (The Record, strata).** He steals my metaphor and then refuses to animate it. Navy everything, text-only progress. Fine for a registry, but it cannot be the first thing people reach for. His logo-as-legend is the one thing he got right.

## What I'll steal
- **Tomas: the logo is the legend** (solid, dashed, faint). It makes the mark teach the labels, and it is more meaningful than my plain three bands. I'm redrawing the logo this way.
- **Ines/Mara/Tomas/Kofi/Priya: one auto-detecting box.** All five agreed, and it is right: one decision for a grandparent. Dropping my second path.
- **Ines: body 20px, 56px tap targets, details behind a button.** Hashes and "trail #1" move under "Technical details". My 18px was too small.
- **Priya: Web Share Target and the 300px-legible share card test.** Her share loop is more concrete than mine.
- **Mara: native `<details>` and no-JS first.** Fewer moving parts.
- **Honest progress (Mara, Priya, Tomas):** no fake percent. My bands now tick only on real server steps.

## Revised position
1. **Concept/name:** Bedrock, STRATA. Layers of evidence, one drill line. Tagline: "Evidence, not verdicts."
2. **Logo:** `round2/dex-logo.svg`: sand solid band (Found), dashed outline band (Not found), amber bedrock band, drill line. Legend and mark in one.
3. **Palette:** light paper `#F6F1E7`, ink `#1B1A17`, Core Amber `#D9822B`, slate `#1F3A4D`, sand `#E8DCC4`, link `#8A4B12`. Dark `#14110E`, ink `#F2EBDD`, amber `#F0A04B`, slate-light `#8FB8D0`. No green, no red.
4. **Type:** Fraunces 700 headlines (H1 36/1.08), Atkinson Hyperlegible body **20/1.55**, label 16 bold sentence case, JetBrains Mono 13.
5. **Home:** one box, one button **"Dig down"**, 56px, amber. H1 "Doubt a story? Dig down to what it stands on." Three strata rows explain, then "No ads. No tracking. Not stored."
6. **Trail:** a one-sentence summary, claims in story order, label bars: solid (Found in a cited source), hatched (Only repeated in a copy), dashed (Not found). Three-line core sample of sources below. "Technical details" collapsed.
7. **Progress:** four real-step bands, meta refresh 3 s, only newly found bands animate.
8. **Motion:** The Dig 420 ms `cubic-bezier(.2,.8,.2,1)`, 140 ms stagger. Settle 360 ms, 90 ms stagger. Reduced motion: instant, static.
9. **Voice:** exact labels as briefed; "Not found" helper: "Not found in the linked sources. That does not mean it is false." Sealed copy replaces fingerprinted.
10. **Sharing:** 1200x630 strata card, counts in words, legible at 300px; `share_target` manifest; plain WhatsApp link, optional 1 KB `navigator.share`; drag-to-bookmark "Dig this page".

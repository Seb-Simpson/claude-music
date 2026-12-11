# PRIYA, Round 2

## Attacks

**Dex (Strata, "Dig down").** "Dig down" is a metaphor the user must decode before acting. Nobody typing a WhatsApp forward thinks "dig". It also makes a drill animation the hero while the share loop is an afterthought. Amber `#D9822B` with ink text is the CTA, but amber is also his highlight and bar colour: two competing warm signals, so the button isn't dominant. Pretty, untestable on comprehension.

**Ines (Big Print).** Right about legibility, wrong about the funnel. She hides forwarded-text paste behind a second link on a separate page, yet forwards are the main entry. That is an extra tap and a lost user at the exact moment of doubt. 22px body means about 5 words per line on a 360px phone; reading the evidence sentence becomes scrolling. No share card at all in her pitch, so zero growth loop.

**Kofi (Pebble).** A smiling mascot next to "Not found" cheapens the label and makes the thing a toy. The core user is someone anxious about a scary forward, and a winking stone shrugging at "What we don't know" reads as flippant. Pebble looping 1.6s forever also fights reduced-motion and attention. The share card carries a cartoon: people won't reply to a family group with it.

**Mara (The Record).** No cards, no rounded corners, caps labels at 14px: it looks like a corrections desk, i.e. the establishment doubters distrust, and all-caps at 14px fails older eyes. She also puts the forward-paste behind a `<details>` like Ines. Single signal blue used for both Found and primary button means the CTA and a result label are the same colour: they blur.

**Tomás (Boring Record).** Boring is a trust strategy, not a growth strategy. His own pitch has no above-the-fold share action, no entry point beyond a "Copy link", and no first-5-seconds moment. Source Serif plus Source Sans, 32px H1 is calm and invisible. He will win credibility tests and lose the "first thing people reach for" goal.

## What I'll steal

- **Dex: the `.new` band class so progress animations don't replay on each meta-refresh.** Real bug avoided; my tick-draw would flicker every 3s without it.
- **Tomás: the logo's three marks double as the claim icons.** Better than my tick-only logo story; one system. Adopted for labels.
- **Ines/Mara/Dex: shape plus border style, not tint alone.** My icon plus tint was weaker for greyscale. Adopted: solid, dashed, dotted borders.
- **Ines: move hashes and "trail #1" behind "Technical details".** I had them collapsed but not the source IDs.
- **Kofi: "Try an example" on home, real trail.** An instant demo is the best first-5-seconds activation I missed.
- **All four: the longer label "Not found in the linked sources".** Clearer than bare "Not found".

## Revised position

1. **Concept/name:** Bedrock, "The Receipt". Hero action is Check, then Share. Tagline "Show me the source."
2. **Logo:** unchanged (blue tile, tick stratum). Favicon-safe; no change file.
3. **Palette:** light bg `#FBF7F0`, ink `#1B1A17`, CTA `#1D4ED8` used only for the one primary button. Dark bg `#14161A`, ink `#F2EFE9`, CTA `#8FB0FF`. Labels: Found `#14663A` on `#E6F4EA`; Echo `#7A4A00` on `#FFF1D6`; Not found `#3F4654` on `#ECEFF3` (dark `#8DE0AC`/`#12301F`, `#F2C46B`/`#3A2A0C`, `#C3CAD6`/`#2A2F38`). Result labels never use the CTA blue.
4. **Type:** Atkinson Hyperlegible Next only. Body now 19px/1.55 (up from 18), H1 34px, labels 16px semibold sentence case, quotes in Source Serif 4 20px so evidence looks like print. Mono 13px.
5. **Home:** one auto-detecting box (text and links), button "Show me the source" 56px. Hero "Doubt it? Check it." Sub: "Paste a link or a WhatsApp forward." Below: "Try an example" linking a real trail, then the three-step strip.
6. **Trail:** summary sentence, then the receipt counts, then "Share this receipt" as the sole CTA. Labels: solid 4px left bar plus check (Found), double dashed bar (Echo), dotted bar plus open circle (Not found in the linked sources, with "That doesn't mean it's false."). Hashes behind "Technical details".
7. **Progress:** server-reported checklist, refresh 3s, `.new` class marks only new ticks. Hint at 12s: "Slow sites take longer. This link works later."
8. **Motion:** tick draw 250ms; summary fade-up 300ms; claims 60ms stagger (max 5); press .98 at 100ms. Reduced-motion: all 0ms. Nothing loops.
9. **Voice:** labels "Found in a cited source" / "Only repeated in a copy" / "Not found in the linked sources". CTA "Show me the source". No verdict words.
10. **Sharing:** OG title "3 of 4 claims found in a source", 1200x630 card legible at 300px, pre-filled text "I checked this on Bedrock:". Web Share Target, bookmarklet, `?u=` prefill. Metrics unchanged: share rate 15%, link-click-to-new-check loop.

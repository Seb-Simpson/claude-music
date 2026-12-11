# KOFI, Round 2

## Attacks

**Mara.** "No cards, no rounded corners, no illustrations, ALL-CAPS 14px labels" is a newspaper corrections page. Nobody opens that at 11pm when a WhatsApp forward has scared them. Caps at 14px are also the hardest text for a 75-year-old to read. It will be admired by designers and ignored by the public.

**Ines.** Her accessibility numbers are right and I take them, but "brand is vanity" is the mistake: a white page with a blue button has nothing to remember, nothing to screenshot and nothing to tell a friend about. Hiding the paste-text box behind a second page also makes the WhatsApp forward, our core case, a detour. 22px body means long scrolling on a cracked phone.

**Tomás.** "Boring is trustworthy" confuses boring with credible. His Not found icon is a hollow, empty box: it reads as "failed" or "missing", which is exactly the judging feeling we promised to avoid. Almost no motion means the 30-second wait is a blank stare.

**Priya.** The strongest rival, and still wrong on two things. Sorting claims "Not found first, since that is the doubt" puts the scariest card on top and makes the page feel like an accusation. A tally of "0 only repeated, 0 not found" is a scoreboard, which is the bias-score vibe we banned. And her single blue CTA gives the brand no face.

**Dex.** Strata is the right metaphor, but four of five logos use it (Dex, Ines, Mara, Tomás, Priya): stacked layers are now the category cliché, so none of them is memorable. "Dig down" is jargon a grandparent has to decode, and Fraunces swashes slow older readers.

## What I'll steal

- **One auto-detecting box** (Priya, Tomás, Dex): one decision on the home screen beats my already-one-box with a second thought. I had it; I now copy their "detect link vs text" wording.
- **Atkinson Hyperlegible for body** (Ines, Dex, Priya): better for low vision than Nunito at body sizes. Nunito stays for headlines only.
- **Shape plus words on labels, not colour alone** (Ines, Dex): dashed or solid borders make my pills safe in greyscale.
- **Summary as one sentence, not stat tiles** (all): tiles look like a score.
- **Real step names ticking live on the progress page** (Priya, Tomás): honest, and better than my rotating jokes alone.
- **"Technical details" fold for hashes and trail IDs** (Ines): jargon out of sight.

## Revised position

1. **Concept/name:** Bedrock with Pebble the stone. Unchanged. It is the only non-strata identity in the room.
2. **Logo:** unchanged (`round1/kofi-logo.svg`). It is the only mark with a face.
3. **Palette:** light bg `#FFF8EC`, ink `#2B1D12`, CTA `#C2410C` (white text 5.2:1, darker than before for AA at 17px); dark bg `#1E1610`, ink `#FFF3E0`, CTA `#FF8A3D`. Found `#DDF2E3`/`#14532D`, Echo `#DDEBFF`/`#1E3A8A`, Not found `#F1E7D8`/`#5C4631`. No red.
4. **Type:** Nunito 800 for headings (H1 34/38), Atkinson Hyperlegible Next 400/700 for body 18/28, Source Serif 4 20/30 for quoted evidence, JetBrains Mono 13 for hashes. Tap targets 56px.
5. **Home:** one auto-detect box. H1 "Not sure about that story? Let's check it together." CTA **"Follow the trail"**. Under it: "Nothing stored. No ads. No tracking." Example trail link.
6. **Trail:** top sentence "Pebble followed 3 pages. All 3 claims are in a source." Claims in the order they appear in the story (not Not-found first). Labels: pill with icon, border style (solid, double, dashed) and words: "Found in a cited source" / "Only repeated in a copy" / "Not found" plus "That doesn't mean it's false." Not found icon is an open circle with a question dot, not an empty box. Technical details folded.
7. **Progress:** Pebble rolls along a dotted path, step list ticks from the server ("Reading your link", "Following 4 cited links", "Saving copies", "Matching quotes"), meta refresh 3s, "Usually 20 to 40 seconds. You can close this tab."
8. **Motion:** blink 120ms every 4s, roll 1.6s loop, card enter 260ms ease-out with 60ms stagger, press 90ms scale .97. Reduced motion: everything static, Pebble still.
9. **Voice:** warm, plain, "we" and "Pebble", no jargon ("where it came from", not "provenance"). Never "fake", "debunk" or "verdict".
10. **Sharing:** 1200x630 card with Pebble, story title and "3 of 3 claims found in a source", neutral wording ("Here's the evidence trail"). Web Share button (small same-origin JS, copy-link fallback), PWA share target so a WhatsApp forward lands in the box, browser button "Check with Bedrock".

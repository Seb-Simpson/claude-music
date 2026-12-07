# Glossa: one-page design

**Pitch.** Every day, Glossa invents a language that has never existed: its words, its grammar
and its script. You get a handful of sentences in that script, each beside a picture of what it
says. Work out what each glyph means, then write a new sentence of your own. When you're stuck,
the game shows you its reasoning one honest step at a time, or lets you watch Claude decipher the
whole thing.

**Nearest games, and how we differ.** Linguistics Olympiad "Rosetta" problems (we generate a new
one daily, guarantee one answer and explain every deduction). Wordle and NYT daily puzzles (same
daily ritual and spoiler-free share, but the content is a whole language). Heaven's Vault and
Chants of Sennaar (the joy of deciphering, but ours is a pure, provably fair logic puzzle in
minutes, not a 20-hour adventure).

## Pillars (each rules something out)
1. **Fair by proof.** Every puzzle has exactly one answer that follows from the sentences, checked
   by a solver. No guessing is ever required. (So: no ambiguous pictures, no trick sentences.)
2. **Reasoning you can see.** Hints and mistakes are explained with evidence ("sentence 3 has this
   glyph but shows no cat"). The game says what is proven and what is merely consistent. (So: no
   bare "wrong" buzzers, no hint that just reveals.)
3. **A language, not a cipher.** Grammar is real: word order, plural and tense affixes, adjective
   position, object marking. Each language has a name, a sound and a script of its own. (So: no
   letter-substitution, no English word order in disguise.)
4. **Calm craft.** One screen, no timers shouting, no clutter. Quiet, tactile feedback. (So: no
   confetti storms, no streak-guilt popups.)

## Core loop (2 to 10 minutes)
1. Read the corpus: 3 to 8 sentences. Each is a **tablet** with a pictogram scene on one side and
   the inscription (words of glyphs) on the other.
2. Tap a glyph (in any inscription or in the glossary) and assign it a meaning from the candidates
   (pictogram chips with English glosses). Every instance of that glyph lights up across the corpus
   as you select it, which is the main reasoning aid.
3. A correct assignment inks in with a pen stroke and a soft chime, and its pronunciation is
   revealed. A wrong one is refused with a specific, evidence-based reason, counted as a blot.
4. When ready, do the **task**: compose a new sentence for a scene by tapping glyphs into slots
   (tests vocabulary and grammar), or occasionally read an inscription and pick its scene.
   Wrong answers get a grounded reason ("in this language the verb comes last: see sentence 2").
5. Solve: the language "speaks". Its sentence is sounded out syllable by syllable, the result card
   shows time, hints and blots, and a spoiler-free share string can be copied.

**Hints.** Three levels per hint, each a separate tap: (1) "Look at sentences 2 and 4" (highlight),
(2) the full reasoning step in prose, (3) apply it. Hints come from the same human-technique
solver that grades difficulty.

**Watch Claude decipher it.** On any puzzle, after solving or giving up, play the solver's full
reasoning as an animated walk-through: sentences highlight, glyphs ink in, each step captioned in
plain English. This is the showcase: a mind working, transparently.

## Content
- 18 nouns (10 animate), 6 verbs (2 intransitive), 2 adjectives, 3 affixes (plural, past, object).
- Scenes are drawn in an **Isotype** style (Otto Neurath's pictorial language): one solid
  silhouette pictogram per thing (solid, so pictures never look like the stroke-drawn script), plurals shown by repetition (three of it), big/small by scale, past by a
  marker, the verb as a clear icon between subject and object.
- Tiers: 1 roots only, SVO; 2 any word order; 3 plurals; 4 adjectives; 5 past tense and object
  marking (see `TIERS` in `src/core/types.ts`).
- **Daily**: seed from the date. Difficulty rises through the week (Mon tier 2 … Sat/Sun tier 5).
- **Practice**: any tier, new seed each time. **First contact**: three tutorial puzzles (tiers 1 to 3)
  that teach only by play, with at most one short line of text per screen.

## Screens
Title (today's language name written in its own script, drawing itself) → Puzzle → Solved card.
Plus Practice (tier picker) and a small settings sheet (sound, reduced motion). Phone portrait is
the primary layout: corpus scrolls; glossary and task live in a bottom sheet. Laptop: corpus left,
glossary and task right. Keyboard: arrows/tab move between glyphs, Enter assigns, number keys pick.

## Look and sound
- Paper and ink. A cool, mineral off-white paper (not cream), deep blue-black ink, and **one accent
  per language** (its hue from the seed) used for the glyphs you have deciphered. A dark mode with
  the same logic.
- Typography: Hanken Grotesk for the interface. Literata *italic* for glosses and English
  translations, as linguists set them.
- The invented script is the hero: glyphs drawn as ink strokes, animated stroke by stroke.
- Sound is synthesised (WebAudio): a pen scratch while glyphs draw, a wooden tock on placing a tile,
  a chime that climbs a pentatonic scale with each glyph you decipher, a soft low note for a refused
  guess, and a final cadence. The language's "voice" (syllables) on solve. Off by default until the
  first tap; one toggle.

## Architecture and ownership
| Module | Owner | Exports |
|---|---|---|
| `src/core/` types, realize, rng, engine interface, fixtures | Lead designer | see files |
| `src/lang/` language generator: grammar, phonology, names, script | Language team | `generateLanguage: LanguageFactory` |
| `src/puzzle/` corpus generator, solver, hints, checks, difficulty, daily | Puzzle team | `engine: Engine` |
| `src/ui/`, `src/art/`, `src/audio/`, `index.html`, `src/main.ts`, styles | Presentation team | the app |

Teams code against `src/core/types.ts` and `src/core/engine.ts`. Until real modules exist, use
`src/core/fixture.ts` (`testLanguage`, `samplePuzzle`, `fixtureEngine`). Do not edit another team's
directory or `src/core/` (ask the lead designer). Read the research briefs:
`/tmp/claude-0/s/684634251777/scratchpad/research/B-tech.md` (stack, platform, testing) and
`C-craft.md` (craft checklist).

## Definition of done
- `npm test`, `npx tsc --noEmit` and `npm run build` pass.
- 500+ generated puzzles per tier: solver proves one answer, human-technique solver completes
  without guessing, generation under 150 ms each, difficulty rises with tier.
- Plays fully on an iPhone-sized viewport (touch) and a laptop (mouse and keyboard), no console
  errors, no horizontal scroll, tap targets ≥ 44 px, reduced-motion respected.

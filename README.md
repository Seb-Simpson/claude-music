# Lumen

A living, glowing deep sea that runs in your browser. Every creature in it has its own small
neural-network brain. Nobody wrote their behaviour: they hunt, graze and flee because
the ones that did so in the past left more children.

Tap the water to scatter plankton. Tap a creature to follow it and watch its brain think in
real time. Turn the sound on.

## What is going on

**Brains.** Each creature runs a feed-forward network (18 inputs → 12 hidden → 6 outputs) fifteen
times a second. It senses the nearest food, prey, threat and kin (direction and distance), its own
energy and speed, the local plankton density and a slow internal pulse. Its outputs are thrust,
turn, glow, an urge to bite and two memory values that feed back into the next tick. That
feedback gives each creature a little short-term memory.

**Genes.** A genome holds body size, sensing range, diet (0 is a pure grazer, 1 a pure hunter),
colour, fertility, mutation rate and every brain weight. Children inherit a mutated copy, and the
mutation rate itself evolves.

**Ecology.**
- Plankton grows in blooms around four drifting vents and is carried by divergence-free
  curl-noise currents.
- Grazers convert it efficiently. Hunters are faster but burn more energy, and they can only take
  prey that is small enough for their size and how committed to hunting they are.
- Dead bodies return to the sea as plankton.
- Starving, being eaten and old age all remove creatures, and only those that gather enough
  energy reproduce.

**Species.** When a lineage drifts far enough from its founder's genome it becomes a new species,
gets a Latin name that describes it (*Abyssops gigas* is big; *Orpheus pascens* grazes) and a
chime. The field guide charts every species' population over time.

**Determinism.** The simulation is seeded and runs at a fixed 30 Hz step, separate from
rendering, so the same seed always plays out the same history. The tests rely on this.

## Art direction

**Light comes only from life.** The deep sea is dark, so the only light in Lumen comes from the
creatures. They are drawn into a "life" buffer, which is blurred into a light field. The water's
haze, the marine snow and the plankton are lit by that field, so you see the ocean only where
something is alive.

**Bodies that move like animals.** The simulation treats each creature as a point with a
heading. The renderer gives it a spine that follows the path its head took.

- **Hunters** are fish:
  - their bodies bend through turns, with a limit on how far each joint can bend;
  - a swim wave runs down the spine;
  - they have a forked tail, beating pectoral fins and eyes;
  - the most committed hunters carry an angler's lure.
- **Grazers** are jellies:
  - a bell that contracts with each stroke;
  - tentacles that stream behind, with pulses of light travelling down them;
  - a frilled oral arm, iridescent comb rows and glowing gonads.
- **Life and death:** newborns unfurl, the starved dissolve into specks, and the eaten vanish
  in a flash.

**One orchestrated moment.** The page opens at the sunlit surface. Pressing Dive sinks you
3,200 m: the caustics and god rays fade, marine snow rushes upward, the sound closes over, and
the lights come on one by one. After that the controls fade whenever you stop touching them,
and news arrives as a single line of subtitle.

**A score the sea plays.** Everything is synthesised live:
- a deep-water rumble, and a slow modal pad drifting through four chords;
- births ring as FM glass plucks pitched from the current chord, so the sea is always in key;
- notes wait for the next eighth of a 76 BPM pulse, so a busy sea makes rhythm rather than
  clutter;
- kills thud with a burst of bubbles;
- selecting a creature sends a sonar ping with ping-pong echoes;
- now and then something large calls from far away.

Each sound is panned by its position on screen and muffled with distance from the centre. The
mix is measured at about −19 LUFS integrated with −2.4 dBFS true peak, on the handheld target.

**Colour.** Real bioluminescence is mostly blue-green, with rarer violet, pink and amber. Each
species' hue gene is mapped onto that closed ramp (`src/render/palette.ts`), and the interface
uses exactly the same colours.

## How it is built

No engine and no runtime dependencies, just TypeScript, raw WebGL2 and WebAudio.

| Part | Where |
|------|-------|
| Simulation: genomes, brains, spatial hash, ecology, speciation | `src/sim/` |
| Anatomy: spines, joint limits, jelly tentacles, birth and death animation | `src/render/bodies.ts` |
| Rendering: life buffer (MAX-blended signed-distance bodies), light field, lit water and snow, bloom, grade | `src/render/` |
| Generative score | `src/audio/` |
| Inspector with live brain diagram, field guide with stacked population chart | `src/ui/` |
| Starting creatures, evolved headlessly before shipping | `scripts/evolve.ts` → `src/sim/starters.json` |

The world is a torus: creatures that swim off one edge reappear on the other, and the renderer
draws each one at its nearest wrapped copy. On slower devices the render scale adapts to keep
the frame rate up.

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # simulation tests (determinism, ecology, stability)
npm run build      # typecheck + production build into dist/
npm run evolve     # re-evolve the starter genomes (MINUTES=25 by default)
```

On the intro screen, **Dive** starts from pre-evolved lineages; **Dive among random brains**
lets you watch life work things out from scratch. Tap the water to feed, tap a creature to meet
it, drag to look around, and pinch or scroll to zoom.

---

The previous project in this repository (the falling-notes piano video renderer) lives in git
history at commit `c92d242`.

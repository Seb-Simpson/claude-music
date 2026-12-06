# Lumen

A living, glowing deep sea that runs in your browser. Every creature in it has its own small
neural-network brain. Nobody wrote their behaviour: they hunt, graze, flee and school because
the ones that did so in the past left more children.

Tap anywhere to drop plankton into the water. Tap a creature to follow it and watch its brain
think in real time.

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

## How it is built

No engine and no runtime dependencies, just TypeScript, raw WebGL2 and WebAudio.

| Part | Where |
|------|-------|
| Simulation: genomes, brains, spatial hash, ecology, speciation | `src/sim/` |
| Rendering: SDF creatures drawn as instanced quads, caustic background, half-float wake trails, two-level bloom, ACES tonemapping | `src/render/` |
| Generative score: drifting pad, convolution reverb, birth bells pitched by hue, kill thumps, an arpeggio for each new species | `src/audio/` |
| Inspector with live brain diagram, field guide with stacked population chart | `src/ui/` |
| Starting creatures, evolved headlessly before shipping | `scripts/evolve.ts` → `src/sim/starters.json` |

The world is a torus: creatures that swim off one edge reappear on the other, and the renderer
draws each one at its nearest wrapped copy.

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # simulation tests (determinism, ecology, stability)
npm run build      # typecheck + production build into dist/
npm run evolve     # re-evolve the starter genomes (MINUTES=25 by default)
```

On the intro screen, **Dive in** starts from pre-evolved lineages; **Start from random brains**
lets you watch life work things out from scratch.

---

The previous project in this repository (the falling-notes piano video renderer) lives in git
history at commit `c92d242`.

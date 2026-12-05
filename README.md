# claude-music

Turn any MIDI file into a vertical (1080×1920, 60 fps) falling-notes piano video for YouTube Shorts.
Notes fall onto a real-looking keyboard and land on each key at the exact moment it sounds. The audio
is rendered from the same MIDI with a sampled concert grand, so picture and sound always line up.

What's on screen:

- Each note shows its name (spelled for the song's key, so E♭ songs show B♭, not A♯), and pressed keys show theirs.
- Every strike throws a burst of sparks, a lens streak and a shock ring off the felt; held keys send up drifting embers.
- A lit stage: overhead light shafts, slow haze, out-of-focus lights, film grain, and the keys reflected in black lacquer.

## Quick start

```bash
npm install
npm run render -- songs/deck-the-halls.mid
# → out/deck-the-halls.mp4
```

The first render downloads the Salamander Grand Piano samples (~80 MB, cached in `.cache/`).

Requirements: Node 20+, Python 3 with numpy, ffmpeg, and Chromium (a locally installed
Playwright Chromium is found automatically; set `REMOTION_BROWSER=/path/to/chrome` to choose another).

## Making a video for a new song

1. Get a **piano MIDI file** for the song. For copyrighted songs, use a licensed arrangement, such as
   one from MuseScore.com, which exports to MIDI. Put it in `songs/private/` (that folder is git-ignored).
2. Optionally add a sidecar JSON with the same name to set the on-screen text and look:

   ```json
   // songs/private/underneath-the-tree.json
   {"title": "Underneath the Tree", "artist": "Kelly Clarkson", "theme": "christmas"}
   ```

3. Render:

   ```bash
   npm run render -- songs/private/underneath-the-tree.mid
   ```

### Options

| Option | What it does |
| --- | --- |
| `--title "…"` / `--artist "…"` | Text at the top of the video (overrides the JSON) |
| `--theme christmas\|aurora\|ember` | Look: candlelit gold and cranberry with snow / mint and violet night / amber and rose jazz club |
| `--speed 430` | How fast notes fall, in pixels per second |
| `--stills 5,30,60` | Render PNG frames at those seconds only: a fast way to check the look |
| `--out path.mp4` | Where to write the video |

### Live preview

`npm run studio` opens Remotion Studio with the last prepared song, so you can scrub through and tweak the
design with instant feedback. Run `npm run render` on a song first so its data exists.

## How hands are coloured

- MIDI with two tracks: the track named Left/Right (or the lower-pitched one) is the left hand.
- Anything else: notes below middle C are the left hand.

## How it works

| Part | File |
| --- | --- |
| MIDI → notes, hands, sustain pedal | `src/lib/midi.ts` |
| Which keys to show, key positions | `src/lib/keyboard.ts` |
| Where each note is at a given moment | `src/lib/timeline.ts` |
| Video (Remotion / React) | `src/PianoShort.tsx`, `src/components/` |
| Colour themes | `src/theme.ts` |
| Note names and key detection | `src/lib/noteNames.ts` |
| Haze and grain textures | `scripts/make-textures.py` → `public/textures/` |
| Piano audio (sampler, pedal, reverb) | `audio/sampler.py` |
| Loudness mastering (-14 LUFS for YouTube) | `scripts/lib/audio.ts` |
| Command line | `scripts/render.ts` |

Run the tests with `npm test`.

## Credits and licences

- Piano samples: [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, CC BY 3.0.
  Credit it in your video description, for example: "Piano samples: Salamander Grand Piano by Alexander Holm (CC BY 3.0)".
- Video is built with [Remotion](https://www.remotion.dev). Remotion is free for individuals and companies of up to
  3 people; larger companies need a company licence.
- `songs/deck-the-halls.mid` is an original arrangement of a public-domain carol.

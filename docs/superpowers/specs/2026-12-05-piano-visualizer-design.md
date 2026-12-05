# Piano Visualizer for YouTube Shorts — Design

## Intent
Turn any song (as a MIDI file) into a polished vertical YouTube Short in the
"falling notes" piano style: notes fall down the screen and land on the
correct key at the exact moment that note sounds. Audience: music lovers on
YouTube Shorts. Must look clean and premium (better than typical
Synthesia-style videos) and sound like the song.

## Goals
- One command: `render <song.mid>` → finished 1080×1920 60fps MP4 with audio.
- Works for any piano MIDI file.
- Sample-accurate sync between visuals and audio (both driven by the same MIDI).
- Premium look: title card, glowing falling notes, 88-key keyboard with lit
  keys, hit sparks, progress bar; per-hand colours.
- Per-song config (title, artist, colours, fall speed, key range).

## Non-goals
- Sourcing copyrighted MIDI files (user supplies licensed MIDI, e.g. MuseScore).
- Audio-to-MIDI transcription (possible later).
- Interactive playing / game mode.

## Anti-goals
- Notes visibly out of sync with sound.
- Cluttered or cheap-looking visuals.

## Approaches
1. **Remotion (React) + FluidSynth — chosen.** Code-driven video with official
   Claude Code agent skills, live Studio preview, frame-deterministic render.
   Audio rendered from the same MIDI. (Changed during build: a small numpy sampler
   over the Salamander Grand Piano samples replaced FluidSynth + General MIDI
   SoundFont, for a far more realistic piano.)
2. Pure Python (Skia/numpy → ffmpeg pipe). Faster render, but harder to make
   polished and no live preview. Rejected.
3. Browser canvas + manual screen capture. Fragile timing. Rejected.

## Decisions (builder's calls, approved by user)
- Hand split: MIDI track/channel if two tracks exist, otherwise split by pitch
  (below middle C = left hand).
- Keyboard shows only the song's used range (padded to whole octaves) so keys
  are large on a phone screen; falls back to 88 keys if range is wide.
- Lead-in: notes start above the screen; audio is delayed by the lead-in so the
  first note hits the key exactly when it sounds.
- First demo song: public-domain carol ("Deck the Halls") arranged in-repo,
  until the user provides a licensed "Underneath the Tree" MIDI.

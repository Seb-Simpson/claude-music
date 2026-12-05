# Piano Visualizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run render -- songs/<song>.mid` produces a 1080×1920 60fps falling-notes piano MP4 with synced piano audio.

**Architecture:** Pure TypeScript core (`src/lib`) turns a MIDI file into `SongData` (notes with hand, timing) and computes keyboard layout and per-frame geometry. A Remotion composition draws it. A Node CLI prepares the song (JSON + FluidSynth-rendered, mastered WAV in `public/songs/<id>/`), renders muted video with `@remotion/renderer`, then muxes audio with ffmpeg.

**Tech Stack:** Node 22, TypeScript, Remotion 4, @tonejs/midi, Vitest, FluidSynth 2.3 + SoundFont, ffmpeg.

**Spec:** docs/superpowers/specs/2026-12-05-piano-visualizer-design.md

## Global Constraints
- Output: 1080×1920, 60 fps, H.264 (yuv420p) + AAC, `out/<id>.mp4`.
- Lead-in `LEAD_IN = 2.0` s of falling time before first note; audio delayed by the same amount.
- Visual note bottom edge touches the keyboard top exactly at `note.start + LEAD_IN`.
- No copyrighted MIDI committed to the repo; `songs/` holds only public-domain/user files (`songs/private/` is gitignored).

## Review Focus
- MIDI with one track containing both hands → split by pitch at middle C (60).
- MIDI with leading silence → notes shifted so first note starts at t=0.
- Very short notes (<40 ms) → still visible (min visual height).
- Wide range (> 61 keys) → keyboard falls back to full 88 keys (A0–C8).
- Range must start on a white key and end on a white key (no half-drawn black key at edges).

---

### Task 1: Project scaffold + core lib (midi, keyboard, timeline) with tests
**Files:** `package.json`, `tsconfig.json`, `remotion.config.ts`, `src/lib/{types,midi,keyboard,timeline}.ts`, `tests/*.test.ts`
**Produces:**
- `type Note = {midi:number; start:number; duration:number; velocity:number; hand:'L'|'R'}`
- `parseMidi(data: Uint8Array): {notes: Note[]; duration: number}`
- `isBlack(midi:number): boolean`, `keyRange(notes: Note[]): {low:number; high:number}`, `layoutKeys(low, high, width): KeyLayout[]` with `KeyLayout = {midi, x, width, black}`
- `noteY(note, t, fieldHeight, pxPerSec): {top:number; bottom:number}`, `isActive(note, t): boolean`
- [ ] Tests for each Review Focus line, then implement, `npx vitest run` passes, commit.

### Task 2: Demo song (public domain)
**Files:** `scripts/make-deck-the-halls.mjs` → `songs/deck-the-halls.mid`, `songs/deck-the-halls.json` (title/artist/theme).
- [ ] Two-hand arrangement, two verses; parse it with `parseMidi` and check both hands present. Commit.

### Task 3: Audio pipeline
**Files:** `scripts/lib/audio.mjs` — `renderAudio(midPath, outWav, {leadIn, soundfont})`: fluidsynth → 48 kHz WAV, ffmpeg adelay(leadIn) + loudnorm I=-14 + 1.5 s tail fade.
- [ ] Run on demo; check WAV duration ≈ song + lead-in + tail. Commit.

### Task 4: Remotion composition
**Files:** `src/index.ts`, `src/Root.tsx`, `src/PianoShort.tsx`, `src/components/{Background,NoteField,Keyboard,Sparks,TitleCard,ProgressBar}.tsx`, `src/theme.ts`
- `calculateMetadata` loads `staticFile('songs/<id>/song.json')`, sets `durationInFrames = ceil((duration + LEAD_IN + TAIL) * fps)`.
- [ ] Render stills at key frames, inspect, commit.

### Task 5: CLI + end-to-end render
**Files:** `scripts/render.mjs` (`npm run render -- <mid> [--title --artist --theme]`), README.
- [ ] Render demo end to end; verify A/V sync by checking a note-hit frame against audio onset. Commit, push.

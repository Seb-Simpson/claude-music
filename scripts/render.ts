/**
 * Render a MIDI file to a falling-notes piano Short.
 *
 *   npm run render -- songs/my-song.mid [options]
 *
 * Options:
 *   --title "…"      Title shown on screen (default: sidecar JSON or file name)
 *   --artist "…"     Artist line
 *   --theme name     christmas | aurora | ember
 *   --speed px       Fall speed in pixels per second (default 430)
 *   --stills 1,10,30 Only render PNG stills at these video seconds (fast preview)
 *   --out file.mp4   Output path (default out/<id>.mp4)
 */
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {renderAudio} from './lib/audio';
import {loadSong, songDir, writeSong} from './lib/song';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Prefer a locally installed Chromium so no browser download is needed. */
const findBrowser = () => {
  if (process.env.REMOTION_BROWSER) return process.env.REMOTION_BROWSER;
  const candidates = [
    '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
    '/opt/pw-browsers/headless_shell_as_downloaded/chrome-headless-shell',
  ];
  return candidates.find((c) => existsSync(c)) ?? null;
};

const main = async () => {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      title: {type: 'string'},
      artist: {type: 'string'},
      theme: {type: 'string'},
      speed: {type: 'string'},
      stills: {type: 'string'},
      out: {type: 'string'},
    },
  });
  const mid = positionals[0];
  if (!mid || !existsSync(mid)) {
    console.error('Usage: npm run render -- songs/<song>.mid [--title … --artist … --theme christmas|aurora|ember]');
    process.exit(1);
  }

  const song = loadSong(path.resolve(mid), {
    title: values.title,
    artist: values.artist,
    theme: values.theme,
    speed: values.speed ? Number(values.speed) : undefined,
  });
  console.log(`♪ ${song.title}${song.artist ? ` — ${song.artist}` : ''}: ${song.notes.length} notes, ${song.duration.toFixed(1)}s, theme ${song.theme}`);
  const songJson = writeSong(ROOT, song);
  const dir = songDir(ROOT, song.id);
  const wav = path.join(dir, 'audio.wav');

  const stills = values.stills?.split(',').map(Number);
  if (!stills) {
    console.log('Rendering piano audio…');
    await renderAudio(ROOT, songJson, wav);
  }

  console.log('Bundling…');
  const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src', 'index.ts')});
  const inputProps = {songId: song.id, song: null, withAudio: false};
  const browserExecutable = findBrowser();
  const composition = await selectComposition({serveUrl, id: 'PianoShort', inputProps, browserExecutable});

  mkdirSync(path.join(ROOT, 'out'), {recursive: true});
  if (stills) {
    for (const s of stills) {
      const output = path.join(ROOT, 'out', `${song.id}-${s}s.png`);
      await renderStill({composition, serveUrl, inputProps, output, frame: Math.round(s * composition.fps), browserExecutable});
      console.log(output);
    }
    return;
  }

  const out = path.resolve(values.out ?? path.join(ROOT, 'out', `${song.id}.mp4`));
  const silent = out.replace(/\.mp4$/, '.video.mp4');
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    inputProps,
    codec: 'h264',
    crf: 16,
    pixelFormat: 'yuv420p',
    muted: true,
    outputLocation: silent,
    browserExecutable,
    concurrency: Math.max(1, os.cpus().length),
    onProgress: ({progress}) => {
      const pct = Math.floor(progress * 100);
      if (pct !== last && pct % 5 === 0) process.stdout.write(`\rRendering video… ${pct}%`), (last = pct);
    },
  });
  console.log('\nAdding audio…');
  execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-shortest', '-movflags', '+faststart', out]);
  rmSync(silent);
  console.log(`Done: ${out}`);
};

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

import {execFileSync, spawnSync} from 'node:child_process';
import {rmSync} from 'node:fs';
import path from 'node:path';
// @ts-expect-error plain ESM script without types
import {ensurePiano} from '../fetch-piano.mjs';

/** YouTube normalises playback to about -14 LUFS; master to that. */
const LOUDNORM = 'loudnorm=I=-14:TP=-1.5:LRA=11';

/** Render song.json to a mastered WAV whose first note sounds at song.leadIn seconds. */
export const renderAudio = async (root: string, songJson: string, outWav: string) => {
  const samples: string = await ensurePiano();
  const raw = outWav.replace(/\.wav$/, '.raw.wav');
  execFileSync('python3', ['-I', path.join(root, 'audio', 'sampler.py'), songJson, samples, raw], {stdio: 'inherit'});

  // Two-pass loudness normalisation: measure, then apply one constant gain (no pumping).
  const m = measureLoudness(raw);
  const filter =
    `${LOUDNORM}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`;
  execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', raw, '-af', filter, '-c:a', 'pcm_s16le', outWav]);
  rmSync(raw);
  return outWav;
};

const measureLoudness = (file: string): Record<string, string> => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', `${LOUDNORM}:print_format=json`, '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  const err = r.stderr ?? '';
  return JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1));
};

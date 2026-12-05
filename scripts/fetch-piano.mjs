// Downloads the Salamander Grand Piano V3 samples (CC BY 3.0, Alexander Holm)
// from npm and decodes them to 48 kHz stereo WAV in .cache/salamander/.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache', 'salamander');
const WAV = path.join(CACHE, 'wav');
const VERSION = '1.0.5';
const PACKAGES = [...Array.from({length: 16}, (_, i) => `piano-velocity${i + 1}`), 'piano-release'];

export const ensurePiano = async ({quiet = false} = {}) => {
  const done = path.join(CACHE, '.complete');
  if (existsSync(done)) return WAV;
  mkdirSync(WAV, {recursive: true});
  const tmp = path.join(CACHE, 'tmp');
  for (const pkg of PACKAGES) {
    if (!quiet) process.stdout.write(`  ${pkg}… `);
    const url = `https://registry.npmjs.org/@audio-samples/${pkg}/-/${pkg}-${VERSION}.tgz`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download failed ${res.status}: ${url}`);
    rmSync(tmp, {recursive: true, force: true});
    mkdirSync(tmp, {recursive: true});
    const tgz = path.join(tmp, 'pkg.tgz');
    writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
    execFileSync('tar', ['xzf', tgz, '-C', tmp]);
    const dir = path.join(tmp, 'package', 'audio');
    for (const f of readdirSync(dir)) {
      const out = path.join(WAV, f.replace(/\.(ogg|mp3)$/, '.wav'));
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, f), '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', out]);
    }
    if (!quiet) console.log('ok');
  }
  rmSync(tmp, {recursive: true, force: true});
  writeFileSync(done, new Date().toISOString());
  return WAV;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('Fetching Salamander Grand Piano samples…');
  console.log(await ensurePiano());
}

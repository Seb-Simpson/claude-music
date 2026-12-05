import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {parseMidi} from '../../src/lib/midi';
import {DEFAULT_SPEED, TAIL, leadInFor} from '../../src/lib/layout';
import type {SongData} from '../../src/lib/types';

export type SongOptions = Partial<Pick<SongData, 'title' | 'artist' | 'theme' | 'speed' | 'id'>>;

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'song';

const titleCase = (s: string) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Build SongData from a MIDI file, an optional sidecar <name>.json, and CLI overrides. */
export const loadSong = (midPath: string, overrides: SongOptions = {}): SongData => {
  const base = path.basename(midPath).replace(/\.midi?$/i, '');
  const sidecar = midPath.replace(/\.midi?$/i, '.json');
  const config: SongOptions = existsSync(sidecar) ? JSON.parse(readFileSync(sidecar, 'utf8')) : {};
  const opts = {...config, ...Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined))};

  const parsed = parseMidi(new Uint8Array(readFileSync(midPath)));
  if (parsed.notes.length === 0) throw new Error(`${midPath} contains no notes`);
  const speed = Number(opts.speed ?? DEFAULT_SPEED);
  return {
    id: slug(opts.id ?? base),
    title: opts.title ?? titleCase(base),
    artist: opts.artist ?? '',
    theme: opts.theme ?? 'aurora',
    speed,
    leadIn: leadInFor(speed),
    tail: TAIL,
    ...parsed,
  };
};

export const songDir = (root: string, id: string) => path.join(root, 'public', 'songs', id);

export const writeSong = (root: string, song: SongData) => {
  const dir = songDir(root, song.id);
  mkdirSync(dir, {recursive: true});
  const file = path.join(dir, 'song.json');
  writeFileSync(file, JSON.stringify(song));
  return file;
};

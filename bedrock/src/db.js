// Storage: immutable content-hashed snapshots (the evidence index) and expiring traces.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalize } from './analyze.js';

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL,
  final_url TEXT,
  sha256 TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  published_at TEXT,
  title TEXT,
  site_name TEXT,
  content_type TEXT,
  text TEXT,
  norm TEXT,
  UNIQUE (url, sha256)
);
CREATE TABLE IF NOT EXISTS traces (
  id TEXT PRIMARY KEY,
  input_url TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  result TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS traces_expiry ON traces (expires_at);
CREATE TABLE IF NOT EXISTS trace_snapshots (
  trace_id TEXT NOT NULL REFERENCES traces (id) ON DELETE CASCADE,
  snapshot_id INTEGER NOT NULL REFERENCES snapshots (id),
  PRIMARY KEY (trace_id, snapshot_id)
);`;

const MAX_TEXT = 500_000;

export function openStore(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  const q = {
    insertSnap: db.prepare(`INSERT OR IGNORE INTO snapshots (url, final_url, sha256, fetched_at, published_at, title, site_name, content_type, text, norm)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    snapId: db.prepare('SELECT id FROM snapshots WHERE url = ? AND sha256 = ?'),
    getSnap: db.prepare('SELECT id, url, final_url, sha256, fetched_at, published_at, title, site_name, content_type, text FROM snapshots WHERE id = ?'),
    insertTrace: db.prepare('INSERT INTO traces (id, input_url, created_at, expires_at, result) VALUES (?, ?, ?, ?, ?)'),
    linkSnap: db.prepare('INSERT OR IGNORE INTO trace_snapshots (trace_id, snapshot_id) VALUES (?, ?)'),
    getTrace: db.prepare('SELECT id, input_url, created_at, expires_at, result FROM traces WHERE id = ? AND expires_at > ?'),
    search: db.prepare(`SELECT id, url, title, site_name, published_at, fetched_at, sha256 FROM snapshots
      WHERE instr(norm, ?) > 0 ORDER BY published_at IS NULL, published_at, fetched_at LIMIT 20`),
    purgeTraces: db.prepare('DELETE FROM traces WHERE expires_at <= ?'),
    purgeSnaps: db.prepare('DELETE FROM snapshots WHERE id NOT IN (SELECT snapshot_id FROM trace_snapshots)'),
  };
  return {
    db,
    saveSnapshot(s) {
      const text = (s.text || '').slice(0, MAX_TEXT);
      q.insertSnap.run(s.url, s.finalUrl ?? null, s.sha256, s.fetchedAt, s.publishedAt ?? null, s.title ?? null,
        s.siteName ?? null, s.contentType ?? null, text, normalize(text));
      return q.snapId.get(s.url, s.sha256).id;
    },
    getSnapshot: (id) => q.getSnap.get(id),
    saveTrace(t, snapshotIds) {
      db.exec('BEGIN');
      try {
        q.insertTrace.run(t.id, t.inputUrl, t.createdAt, t.expiresAt, JSON.stringify(t.result));
        for (const sid of snapshotIds) q.linkSnap.run(t.id, sid);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    getTrace(id, now = new Date()) {
      const row = q.getTrace.get(id, now.toISOString());
      return row && { id: row.id, inputUrl: row.input_url, createdAt: row.created_at, expiresAt: row.expires_at, result: JSON.parse(row.result) };
    },
    searchText(phrase) {
      const n = normalize(phrase);
      return n.length >= 12 ? q.search.all(n) : [];
    },
    purgeExpired(now = new Date()) {
      const traces = q.purgeTraces.run(now.toISOString()).changes;
      const snapshots = q.purgeSnaps.run().changes;
      return { traces, snapshots };
    },
    close: () => db.close(),
  };
}

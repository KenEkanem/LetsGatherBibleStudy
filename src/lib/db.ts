import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { searchText } from './text.ts';

type Migration = string | ((db: DatabaseSync) => void);

const MIGRATIONS: Migration[] = [
  `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE studies (
    id INTEGER PRIMARY KEY,
    section TEXT NOT NULL CHECK (section IN ('gathering', 'devotion')),
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    session_date TEXT,
    intro TEXT NOT NULL DEFAULT '',
    parts TEXT NOT NULL DEFAULT '[]',
    conclusion TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE study_refs (
    id INTEGER PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    book TEXT NOT NULL,
    start_chapter INTEGER NOT NULL,
    start_verse INTEGER,
    end_chapter INTEGER NOT NULL,
    end_verse INTEGER,
    start_key INTEGER NOT NULL,
    end_key INTEGER NOT NULL
  );
  CREATE INDEX study_refs_lookup ON study_refs (book, start_key, end_key);
  CREATE TABLE documents (
    id INTEGER PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    stored_name TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE messages (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('general', 'prayer')),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read_at TEXT
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // Word search reads a plain-text copy of each study instead of the stored JSON.
  (database) => {
    database.exec(`ALTER TABLE studies ADD COLUMN search_text TEXT NOT NULL DEFAULT ''`);
    const update = database.prepare('UPDATE studies SET search_text = ? WHERE id = ?');
    for (const row of database.prepare('SELECT id, title, summary, intro, parts, conclusion FROM studies').all() as Record<string, string>[]) {
      update.run(searchText({ topic: '', title: row.title, summary: row.summary, intro: row.intro, parts: JSON.parse(row.parts), conclusion: row.conclusion }), row.id);
    }
  },
  // Let’s Gather studies are listed by topic. Existing studies start with their title as the topic.
  `
  ALTER TABLE studies ADD COLUMN topic TEXT NOT NULL DEFAULT '';
  UPDATE studies SET topic = title WHERE section = 'gathering';
  `,
  // Broad categories such as Faith or Prayer, stored as a JSON list of names.
  `ALTER TABLE studies ADD COLUMN categories TEXT NOT NULL DEFAULT '[]';`,
];

export function dataDir(): string {
  return path.resolve(process.env.DATA_DIR || 'data');
}

export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let i = version; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN');
    try {
      const migration = MIGRATIONS[i];
      if (typeof migration === 'string') db.exec(migration);
      else migration(db);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return db;
}

let current: DatabaseSync | undefined;

export function db(): DatabaseSync {
  if (!current) {
    mkdirSync(dataDir(), { recursive: true });
    current = openDatabase(path.join(dataDir(), 'site.db'));
  }
  return current;
}

/** Swaps the shared connection, used by tests to run against an in-memory database. */
export function useDatabase(database: DatabaseSync): void {
  current = database;
}

export function transaction<T>(work: () => T): T {
  const conn = db();
  conn.exec('BEGIN');
  try {
    const result = work();
    conn.exec('COMMIT');
    return result;
  } catch (error) {
    conn.exec('ROLLBACK');
    throw error;
  }
}

export const now = () => new Date().toISOString();

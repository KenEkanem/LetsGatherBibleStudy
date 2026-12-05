/**
 * Copies the content of the earlier SQLite version of the site into PostgreSQL, once, when moving over.
 *
 *   DATABASE_URL=postgresql://... node scripts/import-sqlite.ts [path/to/old/data]
 *
 * Reads site.db and the uploads/ folder from the old data folder (default ./data) and copies users,
 * studies with their references, documents, messages and settings, keeping their ids so links stay
 * the same. Sign-in sessions are not copied; everyone signs in again. It refuses to run if the
 * target database already has studies, so it cannot copy twice.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { closeDatabase, query, queryOne, transaction, type Param } from '../src/lib/db.ts';

const source = path.resolve(process.argv[2] ?? 'data');
const file = path.join(source, 'site.db');
if (!existsSync(file)) {
  console.error(`No SQLite database at ${file}.`);
  process.exit(1);
}

const old = new DatabaseSync(file, { readOnly: true });
const rows = (sql: string) => old.prepare(sql).all() as Record<string, Param>[];

const existing = await queryOne<{ n: number }>('SELECT COUNT(*)::int AS n FROM studies');
if (existing!.n > 0) {
  console.error('The PostgreSQL database already has studies, so nothing was copied.');
  await closeDatabase();
  process.exit(1);
}

/** Inserts rows with their original ids. */
async function copy(table: string, columns: string[], records: Record<string, Param>[]): Promise<void> {
  for (const record of records) {
    const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
    await query(`INSERT INTO ${table} (${columns.join(', ')}) OVERRIDING SYSTEM VALUE VALUES (${placeholders})`, columns.map((c) => record[c] ?? null));
  }
}

const counts = await transaction(async () => {
  const users = rows('SELECT id, email, name, password_hash, created_at FROM users');
  await copy('users', ['id', 'email', 'name', 'password_hash', 'created_at'], users);

  const studyColumns = ['id', 'section', 'topic', 'categories', 'slug', 'title', 'summary', 'session_date', 'intro', 'parts', 'conclusion', 'search_text', 'status', 'published_at', 'created_at', 'updated_at'];
  const studies = rows(`SELECT ${studyColumns.join(', ')} FROM studies`);
  await copy('studies', studyColumns, studies);

  const refColumns = ['id', 'study_id', 'position', 'book', 'start_chapter', 'start_verse', 'end_chapter', 'end_verse', 'start_key', 'end_key'];
  await copy('study_refs', refColumns, rows(`SELECT ${refColumns.join(', ')} FROM study_refs`));

  const documents = rows('SELECT id, study_id, name, stored_name, mime_type, size, created_at FROM documents').map((doc) => ({
    ...doc,
    content: new Uint8Array(readFileSync(path.join(source, 'uploads', String(doc.stored_name)))),
  }));
  await copy('documents', ['id', 'study_id', 'name', 'mime_type', 'size', 'content', 'created_at'], documents);

  const messages = rows('SELECT id, kind, name, email, body, created_at, read_at FROM messages');
  await copy('messages', ['id', 'kind', 'name', 'email', 'body', 'created_at', 'read_at'], messages);
  await copy('settings', ['key', 'value'], rows('SELECT key, value FROM settings'));

  // New records continue after the highest copied id.
  for (const table of ['users', 'studies', 'study_refs', 'documents', 'messages']) {
    await query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 0) + 1, false)`);
  }
  return { users: users.length, studies: studies.length, documents: documents.length, messages: messages.length };
});

old.close();
await closeDatabase();
console.log(`Copied ${counts.studies} studies, ${counts.documents} documents, ${counts.messages} messages and ${counts.users} admin accounts.`);

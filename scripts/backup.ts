/**
 * Exports everything in the database to a dated folder of plain files, as a copy kept off the server.
 *
 *   npm run backup                 -> backups/<date and time>
 *   npm run backup -- /some/folder -> /some/folder
 *
 * Each table is written as JSON, each uploaded document as its own file in documents/, and the
 * site's own files (the logo) in site-files/.
 * Uses the same database the site uses: DATABASE_URL when set, otherwise the local one.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { closeDatabase, query } from '../src/lib/db.ts';

const target = path.resolve(process.argv[2] ?? path.join('backups', new Date().toISOString().replace(/[:.]/g, '-')));
if (existsSync(path.join(target, 'studies.json'))) {
  console.error(`${target} already contains a backup.`);
  process.exit(1);
}
mkdirSync(path.join(target, 'documents'), { recursive: true });
mkdirSync(path.join(target, 'site-files'), { recursive: true });

for (const table of ['users', 'studies', 'study_refs', 'messages', 'settings']) {
  const rows = await query(`SELECT * FROM ${table} ORDER BY 1`);
  writeFileSync(path.join(target, `${table}.json`), JSON.stringify(rows, null, 2));
}

const documents = await query<{ id: number; study_id: number; name: string; mime_type: string; size: number; created_at: string; content: Uint8Array }>(
  'SELECT * FROM documents ORDER BY id',
);
for (const doc of documents) writeFileSync(path.join(target, 'documents', `${doc.id}-${doc.name}`), doc.content);
const list = documents.map((doc) => ({ id: doc.id, study_id: doc.study_id, name: doc.name, mime_type: doc.mime_type, size: doc.size, created_at: doc.created_at, file: `${doc.id}-${doc.name}` }));
writeFileSync(path.join(target, 'documents.json'), JSON.stringify(list, null, 2));

const siteFiles = await query<{ name: string; mime_type: string; updated_at: string; content: Uint8Array }>('SELECT * FROM site_files ORDER BY name');
for (const file of siteFiles) writeFileSync(path.join(target, 'site-files', file.name), file.content);
writeFileSync(
  path.join(target, 'site-files.json'),
  JSON.stringify(siteFiles.map((file) => ({ name: file.name, mime_type: file.mime_type, updated_at: file.updated_at })), null, 2),
);

await closeDatabase();
console.log(`Backup written to ${target}`);

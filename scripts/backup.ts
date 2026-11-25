/**
 * Copies the database and uploaded documents to a dated folder while the site keeps running.
 *
 *   npm run backup                 -> DATA_DIR/backups/<date and time>
 *   npm run backup -- /some/folder -> /some/folder
 */
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { dataDir, db } from '../src/lib/db.ts';

const target = path.resolve(process.argv[2] ?? path.join(dataDir(), 'backups', new Date().toISOString().replace(/[:.]/g, '-')));
if (existsSync(path.join(target, 'site.db'))) {
  console.error(`${target} already contains a backup.`);
  process.exit(1);
}
mkdirSync(target, { recursive: true });

// VACUUM INTO writes a consistent copy even while visitors are using the site.
db().prepare('VACUUM INTO ?').run(path.join(target, 'site.db'));
const uploads = path.join(dataDir(), 'uploads');
if (existsSync(uploads)) cpSync(uploads, path.join(target, 'uploads'), { recursive: true });

console.log(`Backup written to ${target}`);

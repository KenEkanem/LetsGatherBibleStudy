/**
 * Copies everything from one PostgreSQL database into another, empty one, once, when moving hosts
 * (for example from Supabase to HCode's own PostgreSQL).
 *
 *   SOURCE_DATABASE_URL='postgresql://...supabase...' \
 *   SOURCE_DATABASE_CA="$(cat prod-ca-2021.crt)" \
 *   TARGET_DATABASE_URL='postgresql://...hcode external address...' \
 *   node scripts/copy-database.ts
 *
 * Copies users, studies with their references, documents, messages, settings and site files (the logo),
 * keeping their ids so links stay the same. Sign-in sessions are not copied; everyone signs in again.
 * The source is only read. The target's tables are created if needed, and it refuses to copy into a
 * target that already has content. The copy is one transaction: it all arrives, or nothing does.
 */
import pg from 'pg';
import { openDatabase, poolConfig, type Param } from '../src/lib/db.ts';

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.TARGET_DATABASE_URL;
if (!sourceUrl || !targetUrl) {
  console.error('Set SOURCE_DATABASE_URL (copy from) and TARGET_DATABASE_URL (copy to). See the top of this script.');
  process.exit(2);
}
if (sourceUrl === targetUrl) {
  console.error('The source and target are the same database.');
  process.exit(2);
}

// In the order foreign keys need: a study before its references and documents.
const TABLES = ['users', 'studies', 'study_refs', 'documents', 'messages', 'settings', 'site_files'];
const WITH_IDS = new Set(['users', 'studies', 'study_refs', 'documents', 'messages']);

// DATABASE_CA is the source's certificate here, never the target's.
delete process.env.DATABASE_CA;
const source = new pg.Pool({ ...poolConfig(sourceUrl, process.env.SOURCE_DATABASE_CA), max: 1 });
const target = await openDatabase(targetUrl);

try {
  const sourceTables = new Set(
    (await source.query<{ name: string }>("SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public'")).rows.map((r) => r.name),
  );
  const tables = TABLES.filter((table) => sourceTables.has(table));

  for (const table of TABLES) {
    const [{ n }] = await target.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${table}`);
    if (n > 0) throw new Error(`The target already has rows in ${table}, so nothing was copied.`);
  }

  const counts: Record<string, number> = {};
  const conn = await target.reserve();
  try {
    await conn.exec('BEGIN');
    for (const table of tables) {
      const { rows } = await source.query<Record<string, Param>>(`SELECT * FROM ${table} ORDER BY 1`);
      for (const row of rows) {
        const columns = Object.keys(row);
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
        await conn.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, Object.values(row));
      }
      // New rows continue after the copied ids.
      if (WITH_IDS.has(table)) {
        await conn.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 0) + 1, false)`);
      }
      counts[table] = rows.length;
    }
    await conn.exec('COMMIT');
  } catch (error) {
    await conn.exec('ROLLBACK');
    throw error;
  } finally {
    conn.release();
  }

  // Check every table arrived whole.
  for (const table of tables) {
    const [{ n }] = await target.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${table}`);
    if (n !== counts[table]) throw new Error(`${table}: copied ${counts[table]} rows but the target has ${n}.`);
    console.log(`  ${table.padEnd(11)} ${n}`);
  }
  console.log('Copied. Sign-in sessions were not copied, so everyone signs in again.');
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await source.end();
  await target.close();
}

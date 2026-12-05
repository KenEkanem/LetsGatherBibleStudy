import { query } from './db.ts';

export interface Health {
  ok: boolean;
  /** How long the database took to answer, in milliseconds, or null when it did not answer. */
  databaseMs: number | null;
  /** The commit Render deployed, when running on Render. */
  commit: string | null;
  checkedAt: string;
}

/** Checks that the database answers. Used by /healthz (for machines) and /status (for people). */
export async function checkHealth(): Promise<Health> {
  const commit = process.env.RENDER_GIT_COMMIT ?? null;
  const started = performance.now();
  try {
    await query('SELECT 1');
    return { ok: true, databaseMs: Math.round(performance.now() - started), commit, checkedAt: new Date().toISOString() };
  } catch (error) {
    console.error('Health check: the database did not answer.', error);
    return { ok: false, databaseMs: null, commit, checkedAt: new Date().toISOString() };
  }
}

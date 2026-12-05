import type { APIRoute } from 'astro';
import { query } from '../lib/db.ts';

/**
 * For Render's health check and the deploy pipeline: answers 200 when the site and its database work,
 * with the commit Render deployed (RENDER_GIT_COMMIT), so the pipeline can tell when a new version is live.
 * Error details stay in the logs.
 */
export const GET: APIRoute = async () => {
  const commit = process.env.RENDER_GIT_COMMIT ?? null;
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  try {
    await query('SELECT 1');
    return new Response(JSON.stringify({ status: 'ok', commit }), { headers });
  } catch (error) {
    console.error('Health check: the database did not answer.', error);
    return new Response(JSON.stringify({ status: 'database unavailable', commit }), { status: 503, headers });
  }
};

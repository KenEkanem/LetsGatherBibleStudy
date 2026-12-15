import type { APIRoute } from 'astro';
import { checkHealth } from '../lib/health.ts';

/**
 * For the host's health check and the deploy pipeline: answers 200 when the site and its database work,
 * with the commit the site was built from, so the pipeline can tell when a new version is live.
 * People get the same check as a page at /status. Error details stay in the logs.
 */
export const GET: APIRoute = async () => {
  const health = await checkHealth();
  return new Response(JSON.stringify({ status: health.ok ? 'ok' : 'database unavailable', commit: health.commit }), {
    status: health.ok ? 200 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};

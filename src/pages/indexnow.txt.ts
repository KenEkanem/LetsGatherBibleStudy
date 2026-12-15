import type { APIRoute } from 'astro';
import { indexNowKey } from '../lib/seo.ts';

/** Proves to IndexNow (Bing and others) that change notices for this site come from the site itself. */
export const GET: APIRoute = ({ site }) =>
  new Response(indexNowKey((site ?? new URL('http://localhost:4321')).host), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

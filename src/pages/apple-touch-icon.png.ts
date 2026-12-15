import type { APIRoute } from 'astro';
import { readIcon } from '../lib/logo.ts';

/** The icon phones use when the site is added to the home screen, made from the uploaded logo. Without an uploaded logo there is none, and pages link /favicon.svg instead. */
export const GET: APIRoute = async ({ url }) => {
  const icon = await readIcon(180).catch((error: unknown) => {
    console.error('Could not make the icon from the logo.', error);
    return null;
  });
  if (!icon) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  return new Response(new Uint8Array(icon), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': String(icon.byteLength),
      // The address carries the logo's upload time, so a new logo has a new address.
      'Cache-Control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

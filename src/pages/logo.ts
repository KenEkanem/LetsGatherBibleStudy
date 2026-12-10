import type { APIRoute } from 'astro';
import { readLogo } from '../lib/logo.ts';

export const GET: APIRoute = async ({ url }) => {
  const logo = await readLogo();
  if (!logo) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      'Content-Type': logo.type,
      'Content-Length': String(logo.bytes.byteLength),
      // The address carries the upload time, so a new logo has a new address and the old one can be kept.
      'Cache-Control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      // An SVG opened on its own must not run scripts or load anything.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
};

import type { APIRoute } from 'astro';

/** Search engines may read every public page, but not the admin area or internal pages. */
export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL('/sitemap.xml', site ?? 'http://localhost:4321').href;
  const text = ['User-agent: *', 'Disallow: /admin', 'Disallow: /search', 'Disallow: /status', 'Disallow: /healthz', '', `Sitemap: ${sitemap}`, ''].join('\n');
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
};

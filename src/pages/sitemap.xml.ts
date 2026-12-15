import type { APIRoute } from 'astro';
import { listCategories, listStudies, SECTIONS, studyPath } from '../lib/studies.ts';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Every public page, for search engines. Studies appear as soon as they are published. */
export const GET: APIRoute = async ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const studies = await listStudies({ status: 'published' });
  const newest = studies[0]?.updatedAt;
  const pages: { path: string; modified?: string }[] = [
    { path: '/', modified: newest },
    { path: SECTIONS.gathering.path, modified: studies.find((s) => s.section === 'gathering')?.updatedAt },
    { path: SECTIONS.devotion.path, modified: studies.find((s) => s.section === 'devotion')?.updatedAt },
    { path: '/about' },
    { path: '/contact' },
    ...(await listCategories()).map((category) => ({ path: `/categories/${category.slug}` })),
    ...studies.map((study) => ({ path: studyPath(study), modified: study.updatedAt })),
  ];
  const entries = pages.map(({ path, modified }) =>
    [`  <url>`, `    <loc>${escape(new URL(path, origin).href)}</loc>`, modified && `    <lastmod>${modified}</lastmod>`, `  </url>`].filter(Boolean).join('\n'),
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};

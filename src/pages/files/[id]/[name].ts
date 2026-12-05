import type { APIRoute } from 'astro';
import { readDocument } from '../../../lib/documents.ts';

export const GET: APIRoute = async ({ params, locals }) => {
  const file = await readDocument(Number(params.id), !!locals.user);
  if (!file) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.doc.mimeType,
      'Content-Length': String(file.doc.size),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.doc.name)}`,
      'Cache-Control': 'no-cache',
    },
  });
};

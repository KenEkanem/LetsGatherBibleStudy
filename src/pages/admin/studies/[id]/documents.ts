import type { APIRoute } from 'astro';
import { checkUpload, deleteDocument, listDocuments, saveDocument } from '../../../../lib/documents.ts';
import { getStudy } from '../../../../lib/studies.ts';

export const POST: APIRoute = async ({ params, request, redirect }) => {
  const id = Number(params.id);
  if (!getStudy(id)) return new Response('Not found', { status: 404 });
  const back = `/admin/studies/${id}`;
  const form = await request.formData();

  if (form.get('intent') === 'remove') {
    const documentId = Number(form.get('document'));
    if (listDocuments(id).some((doc) => doc.id === documentId)) deleteDocument(documentId);
    return redirect(`${back}?notice=removed#documents-title`, 303);
  }

  const file = form.get('file');
  const upload = file instanceof File ? file : null;
  const problem = checkUpload(upload);
  const result = problem ? { error: problem } : saveDocument(id, upload!.name, new Uint8Array(await upload!.arrayBuffer()));
  if ('error' in result) return redirect(`${back}?upload-error=${encodeURIComponent(result.error)}#documents-title`, 303);
  return redirect(`${back}?notice=uploaded#documents-title`, 303);
};

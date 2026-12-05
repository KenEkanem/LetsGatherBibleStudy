import type { APIRoute } from 'astro';
import { checkUpload, deleteDocument, listDocuments, saveDocument, UPLOAD_ERRORS } from '../../../../lib/documents.ts';
import { getStudy } from '../../../../lib/studies.ts';
import { badRequest, readForm } from '../../../../lib/forms.ts';

export const POST: APIRoute = async ({ params, request, redirect }) => {
  const id = Number(params.id);
  if (!await getStudy(id)) return new Response('Not found', { status: 404 });
  const back = `/admin/studies/${id}`;
  const form = await readForm(request);
  if (!form) return badRequest();

  if (form.get('intent') === 'remove') {
    const documentId = Number(form.get('document'));
    if ((await listDocuments(id)).some((doc) => doc.id === documentId)) await deleteDocument(documentId);
    return redirect(`${back}?notice=removed#documents-title`, 303);
  }

  const file = form.get('file');
  const upload = file instanceof File ? file : null;
  const problem = checkUpload(upload);
  const result = problem ? { error: problem } : await saveDocument(id, upload!.name, new Uint8Array(await upload!.arrayBuffer()));
  if ('error' in result) return redirect(`${back}?upload-error=${UPLOAD_ERRORS.indexOf(result.error)}#documents-title`, 303);
  return redirect(`${back}?notice=uploaded#documents-title`, 303);
};

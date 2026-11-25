import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dataDir, db, now } from './db.ts';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const TYPES = {
  pdf: { mime: 'application/pdf', signature: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', signature: [0x50, 0x4b, 0x03, 0x04] },
} as const;

export type DocumentType = keyof typeof TYPES;

export interface StudyDocument {
  id: number;
  studyId: number;
  name: string;
  mimeType: string;
  size: number;
}

const uploadsDir = () => path.join(dataDir(), 'uploads');

/** Works out the file type from its contents, so a renamed file cannot pass as a document. */
export function detectType(fileName: string, bytes: Uint8Array): DocumentType | null {
  const extension = path.extname(fileName).slice(1).toLowerCase();
  if (!(extension in TYPES)) return null;
  const type = extension as DocumentType;
  if (!TYPES[type].signature.every((byte, i) => bytes[i] === byte)) return null;
  // Any ZIP file starts like a .docx, so also look for the main Word document part.
  if (type === 'docx' && !Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes('word/document.xml')) return null;
  return type;
}

/** Every message an upload can fail with. The edit page shows them by number, so links cannot carry other text. */
export const UPLOAD_ERRORS = [
  'Choose a file to upload.',
  'The file is larger than 15 MB.',
  'Upload a Word document (.docx) or a PDF.',
  'This file is not a valid Word document (.docx) or PDF.',
] as const;

export type UploadError = (typeof UPLOAD_ERRORS)[number];

export function checkUpload(file: File | null): UploadError | null {
  if (!file || file.size === 0) return UPLOAD_ERRORS[0];
  if (file.size > MAX_UPLOAD_BYTES) return UPLOAD_ERRORS[1];
  if (!/\.(pdf|docx)$/i.test(file.name)) return UPLOAD_ERRORS[2];
  return null;
}

/** Turns "Copia de THE NAME OF JESUS.docx" into a tidy download name. */
export function cleanFileName(name: string, type: DocumentType): string {
  const base = path
    .basename(name)
    .replace(/\.[^.]+$/, '')
    .replace(/^(copia de|copy of)\s+/i, '')
    .replace(/\(\d+\)$/, '')
    .replace(/[^\p{L}\p{N} ,.'’&()-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return `${base || 'Study'}.${type}`;
}

export function saveDocument(studyId: number, originalName: string, bytes: Uint8Array): StudyDocument | { error: UploadError } {
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return { error: UPLOAD_ERRORS[1] };
  const type = detectType(originalName, bytes);
  if (!type) return { error: UPLOAD_ERRORS[3] };
  const storedName = `${randomBytes(16).toString('hex')}.${type}`;
  mkdirSync(uploadsDir(), { recursive: true });
  writeFileSync(path.join(uploadsDir(), storedName), bytes);
  const name = cleanFileName(originalName, type);
  const result = db()
    .prepare('INSERT INTO documents (study_id, name, stored_name, mime_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(studyId, name, storedName, TYPES[type].mime, bytes.byteLength, now());
  return { id: Number(result.lastInsertRowid), studyId, name, mimeType: TYPES[type].mime, size: bytes.byteLength };
}

export function listDocuments(studyId: number): StudyDocument[] {
  return db()
    .prepare('SELECT id, study_id AS studyId, name, mime_type AS mimeType, size FROM documents WHERE study_id = ? ORDER BY id')
    .all(studyId) as unknown as StudyDocument[];
}

/** Returns the file only if the visitor may see it: anyone for published studies, signed-in admins for drafts. */
export function readDocument(id: number, isAdmin: boolean): { doc: StudyDocument; bytes: Buffer } | null {
  const row = db()
    .prepare(
      `SELECT d.id, d.study_id AS studyId, d.name, d.mime_type AS mimeType, d.size, d.stored_name AS storedName, s.status
       FROM documents d JOIN studies s ON s.id = d.study_id WHERE d.id = ?`,
    )
    .get(id) as (StudyDocument & { storedName: string; status: string }) | undefined;
  if (!row || (row.status !== 'published' && !isAdmin)) return null;
  const doc = { id: row.id, studyId: row.studyId, name: row.name, mimeType: row.mimeType, size: row.size };
  try {
    return { doc, bytes: readFileSync(path.join(uploadsDir(), row.storedName)) };
  } catch {
    return null;
  }
}

export function deleteDocument(id: number): void {
  const row = db().prepare('SELECT stored_name FROM documents WHERE id = ?').get(id) as { stored_name: string } | undefined;
  if (!row) return;
  db().prepare('DELETE FROM documents WHERE id = ?').run(id);
  removeFiles([row.stored_name]);
}

export function removeFiles(storedNames: string[]): void {
  for (const name of storedNames) rmSync(path.join(uploadsDir(), path.basename(name)), { force: true });
}

export function formatSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

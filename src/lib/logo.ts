import { now, query, queryOne } from './db.ts';

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);

/** Works out the image type from the file's contents, so a renamed file cannot pass as a logo. */
export function detectLogoType(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  const start = new TextDecoder().decode(bytes.subarray(0, 1024)).replace(/^﻿/, '').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(start)) return 'image/svg+xml';
  return null;
}

export function checkLogo(file: File | null): string | null {
  if (!file || file.size === 0) return 'Choose an image to upload.';
  if (file.size > MAX_LOGO_BYTES) return 'The image is larger than 2 MB.';
  return null;
}

export async function saveLogo(bytes: Uint8Array): Promise<string | null> {
  if (bytes.byteLength > MAX_LOGO_BYTES) return 'The image is larger than 2 MB.';
  const type = detectLogoType(bytes);
  if (!type) return 'Upload a PNG, JPG, WebP or SVG image.';
  await query(
    `INSERT INTO site_files (name, mime_type, content, updated_at) VALUES ('logo', $1, $2, $3)
     ON CONFLICT (name) DO UPDATE SET mime_type = EXCLUDED.mime_type, content = EXCLUDED.content, updated_at = EXCLUDED.updated_at`,
    [type, bytes, now()],
  );
  return null;
}

/** When the logo was last changed, used in its address so browsers fetch a new one; null for the standard mark. */
export async function logoVersion(): Promise<string | null> {
  const row = await queryOne<{ updated_at: string }>("SELECT updated_at FROM site_files WHERE name = 'logo'");
  return row?.updated_at ?? null;
}

export async function readLogo(): Promise<{ type: string; bytes: Buffer } | null> {
  const row = await queryOne<{ mime_type: string; content: Uint8Array }>("SELECT mime_type, content FROM site_files WHERE name = 'logo'");
  return row ? { type: row.mime_type, bytes: Buffer.from(row.content) } : null;
}

export async function removeLogo(): Promise<void> {
  await query("DELETE FROM site_files WHERE name = 'logo'");
}

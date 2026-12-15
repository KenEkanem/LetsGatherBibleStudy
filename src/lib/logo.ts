import sharp from 'sharp';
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
  // Making the icons reads the whole image, so a damaged file is refused here rather than shown broken.
  const icons = await Promise.all(ICON_SIZES.map((size) => makeIcon(bytes, size))).catch(() => null);
  if (!icons) return 'This image could not be read. Try saving it again as a PNG or JPG.';
  const updated = now();
  await query(
    `INSERT INTO site_files (name, mime_type, content, updated_at) VALUES ('logo', $1, $2, $3)
     ON CONFLICT (name) DO UPDATE SET mime_type = EXCLUDED.mime_type, content = EXCLUDED.content, updated_at = EXCLUDED.updated_at`,
    [type, bytes, updated],
  );
  for (const [i, size] of ICON_SIZES.entries()) await storeIcon(size, icons[i], updated);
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
  await query("DELETE FROM site_files WHERE name = 'logo' OR name LIKE 'icon-%'");
}

/** The square sizes made from the logo: the browser tab icon and the phone home-screen icon. */
export const ICON_SIZES = [64, 180] as const;
export type IconSize = (typeof ICON_SIZES)[number];

/**
 * The logo as a square PNG for browser tabs and home screens, or null when there is no logo.
 * Made once per uploaded logo and kept beside it (marked with the logo's upload time), so the
 * image is only processed after an upload, never on each visit.
 */
export async function readIcon(size: IconSize): Promise<Buffer | null> {
  const logo = await queryOne<{ content: Uint8Array; updated_at: string }>("SELECT content, updated_at FROM site_files WHERE name = 'logo'");
  if (!logo) return null;
  const stored = await queryOne<{ content: Uint8Array; updated_at: string }>('SELECT content, updated_at FROM site_files WHERE name = $1', [`icon-${size}`]);
  if (stored?.updated_at === logo.updated_at) return Buffer.from(stored.content);

  // A logo uploaded before icons existed gets them on first request.
  const icon = await makeIcon(logo.content, size);
  await storeIcon(size, icon, logo.updated_at);
  return icon;
}

/** Cropped to a square from the middle, so the picture fills the icon. */
function makeIcon(bytes: Uint8Array, size: IconSize): Promise<Buffer> {
  return sharp(Buffer.from(bytes), { limitInputPixels: 40_000_000 }).resize(size, size, { fit: 'cover' }).png().toBuffer();
}

/** Kept with the logo's upload time, so an icon from an older logo is never served. */
async function storeIcon(size: IconSize, icon: Buffer, logoUpdatedAt: string): Promise<void> {
  await query(
    `INSERT INTO site_files (name, mime_type, content, updated_at) VALUES ($1, 'image/png', $2, $3)
     ON CONFLICT (name) DO UPDATE SET mime_type = EXCLUDED.mime_type, content = EXCLUDED.content, updated_at = EXCLUDED.updated_at`,
    [`icon-${size}`, icon, logoUpdatedAt],
  );
}

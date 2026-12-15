import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { authenticate, checkPassword, createSession, createUser, endSession, rateLimiter, setPassword, userForSession } from '../../src/lib/auth.ts';
import { query, queryOne } from '../../src/lib/db.ts';
import { checkUpload, cleanFileName, deleteDocument, listDocuments, readDocument, saveDocument } from '../../src/lib/documents.ts';
import { importDocx } from '../../src/lib/importDocx.ts';
import { deleteMessage, listMessages, markRead, saveMessage, unreadCount, validateMessage } from '../../src/lib/messages.ts';
import { getSettings, saveSettings, socialLinks, validateSettings } from '../../src/lib/site.ts';
import { FIELDS, getContent, restoreField, saveField, validateField } from '../../src/lib/content.ts';
import sharp from 'sharp';
import { detectLogoType, logoVersion, readIcon, readLogo, removeLogo, saveLogo } from '../../src/lib/logo.ts';
import { createStudy, deleteStudy, publishStudy } from '../../src/lib/studies.ts';
import { studyInput, useTestDatabase } from './setup.ts';

useTestDatabase();

const PASSWORD = 'a long enough password';
const PDF = new TextEncoder().encode('%PDF-1.7\n%test\n');

describe('authentication', () => {
  it('signs in with the right password only', async () => {
    await createUser('owner@example.com', 'Owner', PASSWORD);
    expect((await authenticate('OWNER@example.com', PASSWORD))?.email).toBe('owner@example.com');
    expect(await authenticate('owner@example.com', 'wrong password!!')).toBeNull();
    expect(await authenticate('nobody@example.com', PASSWORD)).toBeNull();
  });

  it('stores only a salted hash of the password', async () => {
    await createUser('owner@example.com', 'Owner', PASSWORD);
    const row = (await queryOne<{ password_hash: string }>('SELECT password_hash FROM users'))!;
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain(PASSWORD);
  });

  it('rejects short passwords', async () => {
    await expect(createUser('owner@example.com', 'Owner', 'short')).rejects.toThrow(/6 characters/);
  });

  it('keeps sessions server side, expires them and ends them on sign out', async () => {
    const user = await createUser('owner@example.com', 'Owner', PASSWORD);
    const { token } = await createSession(user.id);
    expect((await userForSession(token))?.id).toBe(user.id);
    expect(await userForSession('made-up-token')).toBeNull();
    expect(await userForSession(undefined)).toBeNull();
    const stored = (await queryOne<{ id: string }>('SELECT id FROM sessions'))!;
    expect(stored.id).not.toBe(token);

    await query('UPDATE sessions SET expires_at = $1', [Date.now() - 1]);
    expect(await userForSession(token)).toBeNull();

    const second = (await createSession(user.id)).token;
    await endSession(second);
    expect(await userForSession(second)).toBeNull();
  });

  it('signs out every session when the password changes', async () => {
    const user = await createUser('owner@example.com', 'Owner', PASSWORD);
    const { token } = await createSession(user.id);
    await setPassword(user.id, 'another long password');
    expect(await userForSession(token)).toBeNull();
    expect(await checkPassword(user.id, 'another long password')).toBe(true);
    expect(await checkPassword(user.id, PASSWORD)).toBe(false);
  });

  it('limits repeated attempts', async () => {
    const limiter = rateLimiter(2, 60_000);
    expect(limiter.blocked('ip')).toBe(false);
    limiter.hit('ip');
    limiter.hit('ip');
    expect(limiter.blocked('ip')).toBe(true);
    expect(limiter.blocked('other')).toBe(false);
  });
});

describe('documents', () => {
  it('accepts real PDFs and Word files and gives them tidy names', async () => {
    const { id } = await createStudy(studyInput());
    const saved = await saveDocument(id!, 'Copia de THE NAME OF JESUS(1).pdf', PDF);
    expect('error' in saved).toBe(false);
    expect(await listDocuments(id!)).toEqual([expect.objectContaining({ name: 'THE NAME OF JESUS.pdf', mimeType: 'application/pdf' })]);
    expect((await queryOne<{ n: number }>('SELECT COUNT(*)::int AS n FROM documents'))!.n).toBe(1);
    expect(cleanFileName('../../etc/passwd<>.docx', 'docx')).toBe('passwd.docx');
  });

  it('rejects files whose contents do not match their extension', async () => {
    const { id } = await createStudy(studyInput());
    expect(await saveDocument(id!, 'notes.pdf', new TextEncoder().encode('<html>'))).toEqual({ error: expect.stringMatching(/not a valid/) });
    expect(await saveDocument(id!, 'virus.exe', PDF)).toEqual({ error: expect.stringMatching(/not a valid/) });
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode('payload.bin')]);
    expect(await saveDocument(id!, 'renamed.docx', zip)).toEqual({ error: expect.stringMatching(/not a valid/) });
    expect(checkUpload(new File(['x'], 'image.png'))).toMatch(/Word document/);
    expect(checkUpload(new File([], 'empty.pdf'))).toMatch(/Choose a file/);
    expect(checkUpload(new File([new Uint8Array(16 * 1024 * 1024)], 'big.pdf'))).toMatch(/15 MB/);
  });

  it('serves documents of drafts only to signed-in admins', async () => {
    const { id } = await createStudy(studyInput());
    const doc = await saveDocument(id!, 'study.pdf', PDF);
    if ('error' in doc) throw new Error(doc.error);
    expect(await readDocument(doc.id, false)).toBeNull();
    expect((await readDocument(doc.id, true))?.bytes.length).toBe(PDF.length);
    await publishStudy(id!);
    expect((await readDocument(doc.id, false))?.doc.name).toBe('study.pdf');
  });

  it('stores the file itself in the database and removes it when a document or study is deleted', async () => {
    const { id } = await createStudy(studyInput());
    const first = await saveDocument(id!, 'a.pdf', PDF);
    await saveDocument(id!, 'b.pdf', PDF);
    if ('error' in first) throw new Error(first.error);
    const count = async () => (await queryOne<{ n: number }>('SELECT COUNT(*)::int AS n FROM documents'))!.n;
    await deleteDocument(first.id);
    expect(await count()).toBe(1);
    await deleteStudy(id!);
    expect(await count()).toBe(0);
  });
});

describe('contact messages', () => {
  it('validates, stores and manages messages', async () => {
    expect(validateMessage({ kind: 'prayer', name: '', email: 'nope', body: '' })).toEqual({
      name: expect.any(String),
      email: expect.any(String),
      body: expect.any(String),
    });
    expect(validateMessage({ kind: 'other' as 'prayer', name: 'A', email: 'a@b.co', body: 'Hello there' }).kind).toBeDefined();

    const id = await saveMessage({ kind: 'prayer', name: ' Ruth ', email: 'ruth@example.com', body: 'Please pray for my family.' });
    expect((await listMessages())[0]).toMatchObject({ id, kind: 'prayer', name: 'Ruth', readAt: null });
    expect(await unreadCount()).toBe(1);
    await markRead(id, true);
    expect(await unreadCount()).toBe(0);
    await deleteMessage(id);
    expect(await listMessages()).toEqual([]);
  });
});

describe('site details', () => {
  it('saves contact details and names social platforms', async () => {
    const settings = { ...(await getSettings()), gatherEmail: 'hello@example.org', socials: 'https://www.instagram.com/letsgather\nhttps://youtu.be/abc' };
    expect(validateSettings(settings)).toEqual({});
    await saveSettings(settings);
    expect((await getSettings()).gatherEmail).toBe('hello@example.org');
    expect(socialLinks((await getSettings()).socials).map((l) => l.label)).toEqual(['Instagram', 'YouTube']);
  });

  it('rejects invalid emails and unsafe links', async () => {
    const errors = validateSettings({ ...(await getSettings()), prayerEmail: 'pray', socials: 'javascript:alert(1)' });
    expect(errors.prayerEmail).toBeDefined();
    expect(errors.socials).toMatch(/Line 1/);
  });
});

const SOURCE = path.resolve('ErmelindaContent');

describe.runIf(existsSync(SOURCE))('importing the owner’s documents', () => {
  const files = existsSync(SOURCE)
    ? readdirSync(SOURCE, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .flatMap((d) => readdirSync(path.join(SOURCE, d.name)).filter((f) => f.endsWith('.docx')).map((f) => path.join(SOURCE, d.name, f)))
    : [];

  it.each(files)('imports %s as a valid draft with questions', async (file) => {
    const { study, report } = await importDocx(readFileSync(file), 'gathering');
    expect(study.title.length).toBeGreaterThan(3);
    expect(report.questions).toBeGreaterThan(0);
    const { id, errors } = await createStudy(study);
    expect(errors).toEqual({});
    expect(id).toBeDefined();
  });
});

describe('page wording', () => {
  it('shows the standard wording until it is changed, and restores it', async () => {
    expect((await getContent()).text('aboutTitle')).toBe(FIELDS.aboutTitle.value);
    await saveField('aboutTitle', '  We *gather* weekly  ', 'large');
    let content = await getContent();
    expect(content.text('aboutTitle')).toBe('We *gather* weekly');
    expect(content.size('aboutTitle')).toBe('large');
    expect(content.changed('aboutTitle')).toBe(true);
    await restoreField('aboutTitle');
    content = await getContent();
    expect(content.text('aboutTitle')).toBe(FIELDS.aboutTitle.value);
    expect(content.size('aboutTitle')).toBeUndefined();
    expect(content.changed('aboutTitle')).toBe(false);
  });

  it('treats empty or standard wording as unchanged, and ignores sizes on text that has none', async () => {
    await saveField('footerAbout', '', 'large');
    await saveField('homeTagline', FIELDS.homeTagline.value);
    const content = await getContent();
    expect(content.changed('footerAbout')).toBe(false);
    expect(content.changed('homeTagline')).toBe(false);
    expect(content.size('footerAbout')).toBeUndefined();
  });

  it('limits the length by kind of text', () => {
    expect(validateField('homeTitle', 'x'.repeat(301))).toMatch(/under 300/);
    expect(validateField('about', 'x'.repeat(3000))).toBeUndefined();
  });
});

describe('logo', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  it('recognises images by their contents, not their names', () => {
    expect(detectLogoType(PNG)).toBe('image/png');
    expect(detectLogoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectLogoType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(detectLogoType(new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('image/svg+xml');
    expect(detectLogoType(new TextEncoder().encode('<html><svg></svg></html>'))).toBeNull();
    expect(detectLogoType(new TextEncoder().encode('%PDF-1.4'))).toBeNull();
  });

  it('stores, replaces and removes the logo', async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).png().toBuffer();
    const jpeg = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    expect(await logoVersion()).toBeNull();
    expect(await saveLogo(new TextEncoder().encode('not an image'))).toMatch(/PNG, JPG, WebP or SVG/);
    // Looks like a PNG from its first bytes, but is damaged.
    expect(await saveLogo(PNG)).toMatch(/could not be read/);
    expect(await logoVersion()).toBeNull();
    expect(await saveLogo(png)).toBeNull();
    const first = await logoVersion();
    expect(first).not.toBeNull();
    expect(await readLogo()).toEqual({ type: 'image/png', bytes: png });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await saveLogo(jpeg)).toBeNull();
    expect(await logoVersion()).not.toBe(first);
    await removeLogo();
    expect(await readLogo()).toBeNull();
  });

  it('makes square tab and home-screen icons from the logo, and remakes them for a new logo', async () => {
    expect(await readIcon(64)).toBeNull();
    // A tall picture, as logos often are: the icon is cropped square.
    const tall = await sharp({ create: { width: 120, height: 200, channels: 3, background: '#336699' } }).png().toBuffer();
    expect(await saveLogo(tall)).toBeNull();
    for (const size of [64, 180] as const) {
      const meta = await sharp((await readIcon(size))!).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(['png', size, size]);
    }
    const first = await readIcon(64);
    expect(await readIcon(64)).toEqual(first);
    // A logo stored before icons existed gets them when first asked for.
    await query("DELETE FROM site_files WHERE name LIKE 'icon-%'");
    expect(await readIcon(64)).toEqual(first);

    await new Promise((resolve) => setTimeout(resolve, 5));
    await saveLogo(await sharp({ create: { width: 50, height: 50, channels: 3, background: '#ff0000' } }).png().toBuffer());
    const { data } = await sharp((await readIcon(64))!).raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 3)]).toEqual([255, 0, 0]);

    await removeLogo();
    expect(await readIcon(64)).toBeNull();
    expect(await queryOne("SELECT name FROM site_files WHERE name LIKE 'icon-%'")).toBeUndefined();
  });
});

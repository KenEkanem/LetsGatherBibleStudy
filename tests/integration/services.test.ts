import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { authenticate, checkPassword, createSession, createUser, endSession, rateLimiter, setPassword, userForSession } from '../../src/lib/auth.ts';
import { query, queryOne } from '../../src/lib/db.ts';
import { checkUpload, cleanFileName, deleteDocument, listDocuments, readDocument, saveDocument } from '../../src/lib/documents.ts';
import { importDocx } from '../../src/lib/importDocx.ts';
import { deleteMessage, listMessages, markRead, saveMessage, unreadCount, validateMessage } from '../../src/lib/messages.ts';
import { getSettings, saveSettings, socialLinks, validateSettings } from '../../src/lib/site.ts';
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
    await expect(createUser('owner@example.com', 'Owner', 'short')).rejects.toThrow(/12 characters/);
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

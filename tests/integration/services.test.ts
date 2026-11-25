import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { authenticate, checkPassword, createSession, createUser, endSession, rateLimiter, setPassword, userForSession } from '../../src/lib/auth.ts';
import { db } from '../../src/lib/db.ts';
import { checkUpload, cleanFileName, deleteDocument, listDocuments, readDocument, saveDocument } from '../../src/lib/documents.ts';
import { importDocx } from '../../src/lib/importDocx.ts';
import { deleteMessage, listMessages, markRead, saveMessage, unreadCount, validateMessage } from '../../src/lib/messages.ts';
import { getSettings, saveSettings, socialLinks, validateSettings } from '../../src/lib/site.ts';
import { createStudy, deleteStudy, publishStudy } from '../../src/lib/studies.ts';
import { studyInput, useTestDatabase } from './setup.ts';

useTestDatabase();

const PASSWORD = 'a long enough password';
const PDF = new TextEncoder().encode('%PDF-1.7\n%test\n');
const uploads = () => path.join(process.env.DATA_DIR!, 'uploads');

describe('authentication', () => {
  it('signs in with the right password only', () => {
    createUser('owner@example.com', 'Owner', PASSWORD);
    expect(authenticate('OWNER@example.com', PASSWORD)?.email).toBe('owner@example.com');
    expect(authenticate('owner@example.com', 'wrong password!!')).toBeNull();
    expect(authenticate('nobody@example.com', PASSWORD)).toBeNull();
  });

  it('stores only a salted hash of the password', () => {
    createUser('owner@example.com', 'Owner', PASSWORD);
    const row = db().prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain(PASSWORD);
  });

  it('rejects short passwords', () => {
    expect(() => createUser('owner@example.com', 'Owner', 'short')).toThrow(/12 characters/);
  });

  it('keeps sessions server side, expires them and ends them on sign out', () => {
    const user = createUser('owner@example.com', 'Owner', PASSWORD);
    const { token } = createSession(user.id);
    expect(userForSession(token)?.id).toBe(user.id);
    expect(userForSession('made-up-token')).toBeNull();
    expect(userForSession(undefined)).toBeNull();
    const stored = db().prepare('SELECT id FROM sessions').get() as { id: string };
    expect(stored.id).not.toBe(token);

    db().prepare('UPDATE sessions SET expires_at = ?').run(Date.now() - 1);
    expect(userForSession(token)).toBeNull();

    const second = createSession(user.id).token;
    endSession(second);
    expect(userForSession(second)).toBeNull();
  });

  it('signs out every session when the password changes', () => {
    const user = createUser('owner@example.com', 'Owner', PASSWORD);
    const { token } = createSession(user.id);
    setPassword(user.id, 'another long password');
    expect(userForSession(token)).toBeNull();
    expect(checkPassword(user.id, 'another long password')).toBe(true);
    expect(checkPassword(user.id, PASSWORD)).toBe(false);
  });

  it('limits repeated attempts', () => {
    const limiter = rateLimiter(2, 60_000);
    expect(limiter.blocked('ip')).toBe(false);
    limiter.hit('ip');
    limiter.hit('ip');
    expect(limiter.blocked('ip')).toBe(true);
    expect(limiter.blocked('other')).toBe(false);
  });
});

describe('documents', () => {
  it('accepts real PDFs and Word files and gives them tidy names', () => {
    const { id } = createStudy(studyInput());
    const saved = saveDocument(id!, 'Copia de THE NAME OF JESUS(1).pdf', PDF);
    expect('error' in saved).toBe(false);
    expect(listDocuments(id!)).toEqual([expect.objectContaining({ name: 'THE NAME OF JESUS.pdf', mimeType: 'application/pdf' })]);
    expect(readdirSync(uploads())).toHaveLength(1);
    expect(cleanFileName('../../etc/passwd<>.docx', 'docx')).toBe('passwd.docx');
  });

  it('rejects files whose contents do not match their extension', () => {
    const { id } = createStudy(studyInput());
    expect(saveDocument(id!, 'notes.pdf', new TextEncoder().encode('<html>'))).toEqual({ error: expect.stringMatching(/not a valid/) });
    expect(saveDocument(id!, 'virus.exe', PDF)).toEqual({ error: expect.stringMatching(/not a valid/) });
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode('payload.bin')]);
    expect(saveDocument(id!, 'renamed.docx', zip)).toEqual({ error: expect.stringMatching(/not a valid/) });
    expect(checkUpload(new File(['x'], 'image.png'))).toMatch(/Word document/);
    expect(checkUpload(new File([], 'empty.pdf'))).toMatch(/Choose a file/);
    expect(checkUpload(new File([new Uint8Array(16 * 1024 * 1024)], 'big.pdf'))).toMatch(/15 MB/);
  });

  it('serves documents of drafts only to signed-in admins', () => {
    const { id } = createStudy(studyInput());
    const doc = saveDocument(id!, 'study.pdf', PDF);
    if ('error' in doc) throw new Error(doc.error);
    expect(readDocument(doc.id, false)).toBeNull();
    expect(readDocument(doc.id, true)?.bytes.length).toBe(PDF.length);
    publishStudy(id!);
    expect(readDocument(doc.id, false)?.doc.name).toBe('study.pdf');
  });

  it('removes files from disk when a document or study is deleted', () => {
    const { id } = createStudy(studyInput());
    const first = saveDocument(id!, 'a.pdf', PDF);
    saveDocument(id!, 'b.pdf', PDF);
    if ('error' in first) throw new Error(first.error);
    deleteDocument(first.id);
    expect(readdirSync(uploads())).toHaveLength(1);
    const files = deleteStudy(id!);
    expect(files).toHaveLength(1);
  });
});

describe('contact messages', () => {
  it('validates, stores and manages messages', () => {
    expect(validateMessage({ kind: 'prayer', name: '', email: 'nope', body: '' })).toEqual({
      name: expect.any(String),
      email: expect.any(String),
      body: expect.any(String),
    });
    expect(validateMessage({ kind: 'other' as 'prayer', name: 'A', email: 'a@b.co', body: 'Hello there' }).kind).toBeDefined();

    const id = saveMessage({ kind: 'prayer', name: ' Ruth ', email: 'ruth@example.com', body: 'Please pray for my family.' });
    expect(listMessages()[0]).toMatchObject({ id, kind: 'prayer', name: 'Ruth', readAt: null });
    expect(unreadCount()).toBe(1);
    markRead(id, true);
    expect(unreadCount()).toBe(0);
    deleteMessage(id);
    expect(listMessages()).toEqual([]);
  });
});

describe('site details', () => {
  it('saves contact details and names social platforms', () => {
    const settings = { ...getSettings(), gatherEmail: 'hello@example.org', socials: 'https://www.instagram.com/letsgather\nhttps://youtu.be/abc' };
    expect(validateSettings(settings)).toEqual({});
    saveSettings(settings);
    expect(getSettings().gatherEmail).toBe('hello@example.org');
    expect(socialLinks(getSettings().socials).map((l) => l.label)).toEqual(['Instagram', 'YouTube']);
  });

  it('rejects invalid emails and unsafe links', () => {
    const errors = validateSettings({ ...getSettings(), prayerEmail: 'pray', socials: 'javascript:alert(1)' });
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
    const { id, errors } = createStudy(study);
    expect(errors).toEqual({});
    expect(id).toBeDefined();
  });
});

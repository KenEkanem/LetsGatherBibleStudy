import nodemailer from 'nodemailer';
import { rateLimiter } from './auth.ts';
import { now, query, queryOne } from './db.ts';
import { getSettings } from './site.ts';

export type MessageKind = 'general' | 'prayer';

export interface MessageInput {
  kind: MessageKind;
  name: string;
  email: string;
  body: string;
}

export interface Message extends MessageInput {
  id: number;
  createdAt: string;
  readAt: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateMessage(input: MessageInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.kind !== 'general' && input.kind !== 'prayer') errors.kind = 'Choose what your message is about.';
  if (!input.name.trim()) errors.name = 'Please tell us your name.';
  else if (input.name.length > 100) errors.name = 'Please keep your name under 100 characters.';
  if (!EMAIL.test(input.email.trim()) || input.email.length > 200) errors.email = 'Please enter a valid email address so we can reply.';
  if (input.body.trim().length < 5) errors.body = 'Please write your message.';
  else if (input.body.length > 5000) errors.body = 'Please keep your message under 5,000 characters.';
  return errors;
}

export async function saveMessage(input: MessageInput): Promise<number> {
  const row = await queryOne<{ id: number }>('INSERT INTO messages (kind, name, email, body, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id', [
    input.kind,
    input.name.trim(),
    input.email.trim(),
    input.body.trim(),
    now(),
  ]);
  return row!.id;
}

export async function listMessages(): Promise<Message[]> {
  return query<Message>('SELECT id, kind, name, email, body, created_at AS "createdAt", read_at AS "readAt" FROM messages ORDER BY id DESC');
}

export async function unreadCount(): Promise<number> {
  return (await queryOne<{ n: number }>('SELECT COUNT(*)::int AS n FROM messages WHERE read_at IS NULL'))!.n;
}

export async function markRead(id: number, read: boolean): Promise<void> {
  await query('UPDATE messages SET read_at = $1 WHERE id = $2', [read ? now() : null, id]);
}

export async function deleteMessage(id: number): Promise<void> {
  await query('DELETE FROM messages WHERE id = $1', [id]);
}

/**
 * Emails a copy of the message to the Let's Gather or prayer request address when SMTP is configured.
 * The message is already saved, so this runs in the background and a mail failure is only logged.
 */
export async function notify(input: MessageInput): Promise<void> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  const settings = await getSettings();
  const to = input.kind === 'prayer' ? settings.prayerEmail || settings.gatherEmail : settings.gatherEmail;
  if (!SMTP_HOST || !SMTP_FROM || !to) return;
  try {
    const port = Number(SMTP_PORT || 587);
    await nodemailer
      .createTransport({
        host: SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      })
      .sendMail({
        from: SMTP_FROM,
        to,
        replyTo: input.email,
        subject: input.kind === 'prayer' ? `Prayer request from ${input.name}` : `Message from ${input.name}`,
        text: `${input.body}\n\n${input.name} <${input.email}>`,
      });
  } catch (error) {
    console.error('Could not send the contact notification email:', error instanceof Error ? error.message : error);
  }
}

/** Messages allowed per address in an hour. */
export const contactLimiter = rateLimiter(5, 60 * 60_000);

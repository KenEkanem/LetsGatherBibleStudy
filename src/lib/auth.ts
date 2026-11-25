import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { db, now } from './db.ts';

export const SESSION_COOKIE = 'lg_session';
export const SESSION_DAYS = 14;
export const MIN_PASSWORD_LENGTH = 12;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export interface User {
  id: number;
  email: string;
  name: string;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT.keylen, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = scryptSync(password, Buffer.from(salt, 'base64'), expected.length, SCRYPT);
  return timingSafeEqual(actual, expected);
}

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > 200) return 'Use at most 200 characters.';
  return null;
}

export function createUser(email: string, name: string, password: string): User {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const result = db()
    .prepare('INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)')
    .run(email.trim(), name.trim(), hashPassword(password), now());
  return { id: Number(result.lastInsertRowid), email: email.trim(), name: name.trim() };
}

export function setPassword(userId: number, password: string): void {
  db().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), userId);
  db().prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = hashPassword(randomBytes(16).toString('hex'));

export function authenticate(email: string, password: string): User | null {
  const row = db().prepare('SELECT id, email, name, password_hash FROM users WHERE email = ?').get(email.trim()) as
    | (User & { password_hash: string })
    | undefined;
  const valid = verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  return row && valid ? { id: row.id, email: row.email, name: row.name } : null;
}

export function checkPassword(userId: number, password: string): boolean {
  const row = db().prepare('SELECT password_hash FROM users WHERE id = ?').get(userId) as { password_hash: string } | undefined;
  return !!row && verifyPassword(password, row.password_hash);
}

const tokenId = (token: string) => createHash('sha256').update(token).digest('hex');

/** Starts a session and returns the token for the cookie. Only its hash is stored. */
export function createSession(userId: number): { token: string; expires: Date } {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  db().prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db().prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(tokenId(token), userId, expires.getTime(), now());
  return { token, expires };
}

export function userForSession(token: string | undefined): User | null {
  if (!token) return null;
  const row = db()
    .prepare('SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?')
    .get(tokenId(token), Date.now()) as User | undefined;
  return row ? { id: row.id, email: row.email, name: row.name } : null;
}

export function endSession(token: string | undefined): void {
  if (token) db().prepare('DELETE FROM sessions WHERE id = ?').run(tokenId(token));
}

/** Counts attempts per key in a sliding window. Kept in memory, which suits a single server process. */
export function rateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  const recent = (key: string) => (hits.get(key) ?? []).filter((t) => t > Date.now() - windowMs);
  return {
    blocked: (key: string) => recent(key).length >= limit,
    hit(key: string) {
      if (hits.size > 10_000) hits.clear();
      hits.set(key, [...recent(key), Date.now()]);
    },
  };
}

/** Failed sign-ins allowed per address in 15 minutes. */
export const loginLimiter = rateLimiter(5, 15 * 60_000);

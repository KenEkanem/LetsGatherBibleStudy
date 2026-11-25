/**
 * Creates the admin account, or sets a new password for an existing one.
 *
 *   npm run admin -- owner@example.com "Owner Name"
 *
 * The password is typed at a hidden prompt, or read from ADMIN_PASSWORD for automated setups.
 */
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { createUser, passwordProblem, setPassword } from '../src/lib/auth.ts';
import { db } from '../src/lib/db.ts';

const [email, name = 'Admin'] = process.argv.slice(2);
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run admin -- <email> ["Full name"]');
  process.exit(1);
}

function ask(question: string): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    muted = true;
  });
}

let password = process.env.ADMIN_PASSWORD ?? '';
if (!password) {
  password = await ask('New password: ');
  if ((await ask('Type it again: ')) !== password) {
    console.error('The passwords do not match.');
    process.exit(1);
  }
}

const problem = passwordProblem(password);
if (problem) {
  console.error(problem);
  process.exit(1);
}

const existing = db().prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
if (existing) {
  setPassword(existing.id, password);
  console.log(`Password updated for ${email}. Any existing sessions have been signed out.`);
} else {
  createUser(email, name, password);
  console.log(`Admin account created for ${email}.`);
}

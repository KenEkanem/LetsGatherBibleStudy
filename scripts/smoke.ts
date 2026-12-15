/**
 * Checks a running copy of the site from the outside, as a visitor would.
 *
 *   node scripts/smoke.ts https://letsgatherbiblestudy.example
 *   node scripts/smoke.ts https://letsgatherbiblestudy.example <commit>
 *
 * With a commit, it first waits (up to 20 minutes) until /healthz reports that commit, so it can
 * follow a deploy that is still building. If the site never reports a commit (a host that builds without
 * git), it waits 10 minutes and then checks whatever is live. Exits with an error if any check fails. Only reads pages.
 */
export {};

const [base, commit] = process.argv.slice(2);
if (!base) {
  console.error('Give the site address, for example: node scripts/smoke.ts https://letsgatherbiblestudy.example');
  process.exit(2);
}
const site = base.replace(/\/+$/, '');

const get = (path: string, follow = false) =>
  fetch(site + path, { redirect: follow ? 'follow' : 'manual', signal: AbortSignal.timeout(90_000) });

async function waitForCommit(expected: string): Promise<void> {
  const deadline = Date.now() + 20 * 60_000;
  const unknownDeadline = Date.now() + 10 * 60_000;
  let last = '';
  let seenCommit = false;
  while (Date.now() < deadline) {
    try {
      const health = (await (await get('/healthz')).json()) as { commit?: string | null };
      if (health.commit === expected) return console.log(`Live on ${expected.slice(0, 7)}.`);
      if (health.commit !== last) console.log(`Still on ${health.commit?.slice(0, 7) ?? 'an unknown version'}, waiting for ${expected.slice(0, 7)}...`);
      last = health.commit ?? '';
      if (health.commit) seenCommit = true;
      if (!seenCommit && Date.now() > unknownDeadline) {
        return console.log('The site does not report its version; checking what is live after 10 minutes.');
      }
    } catch {
      // Waking from sleep or restarting: try again shortly.
    }
    await new Promise((resolve) => setTimeout(resolve, 15_000));
  }
  throw new Error(`The site did not start running ${expected.slice(0, 7)} within 20 minutes. Check the deploy in the hosting dashboard.`);
}

const checks: [string, () => Promise<string | true>][] = [
  ['the site and its database answer', async () => {
    const res = await get('/healthz');
    const body = (await res.json()) as { status: string };
    return res.status === 200 && body.status === 'ok' ? true : `/healthz answered ${res.status} ${body.status}`;
  }],
  ['the home page loads with its share picture and security headers', async () => {
    const res = await get('/');
    const html = await res.text();
    if (res.status !== 200) return `status ${res.status}`;
    if (!/<meta property="og:image" content="https?:\/\/[^"]+\/images\/share\.jpg"/.test(html)) return 'no full og:image address';
    if (!res.headers.get('content-security-policy')) return 'no content-security-policy header';
    if (res.headers.get('x-frame-options') !== 'DENY') return 'x-frame-options is not DENY';
    return true;
  }],
  ...['/lets-gather', '/devotionals', '/about', '/contact', '/search?q=Genesis%201'].map(
    (path): [string, () => Promise<string | true>] => [`${path} loads`, async () => {
      const { status } = await get(path, true);
      return status === 200 ? true : `status ${status}`;
    }],
  ),
  ['the share picture is served as a JPEG', async () => {
    const res = await get('/images/share.jpg');
    return res.status === 200 && res.headers.get('content-type') === 'image/jpeg' ? true : `status ${res.status}, ${res.headers.get('content-type')}`;
  }],
  ['the admin area asks for sign-in', async () => {
    const res = await get('/admin');
    return res.status >= 300 && res.status < 400 && res.headers.get('location')?.includes('/admin/login') ? true : `status ${res.status}`;
  }],
  ['unknown pages return the 404 page', async () => {
    const res = await get('/no-such-page-smoke-test');
    return res.status === 404 ? true : `status ${res.status}`;
  }],
];

if (commit) await waitForCommit(commit);

let failed = 0;
for (const [name, check] of checks) {
  const result = await check().catch((error: Error) => error.message);
  if (result === true) console.log(`  ok    ${name}`);
  else {
    failed++;
    console.log(`  FAIL  ${name}: ${result}`);
  }
}
console.log(failed ? `${failed} of ${checks.length} checks failed on ${site}.` : `All ${checks.length} checks passed on ${site}.`);
process.exit(failed ? 1 : 0);

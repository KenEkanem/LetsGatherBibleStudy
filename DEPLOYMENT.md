# Deployment

The site is one Node.js web service plus a PostgreSQL database. Everything is in the database: studies, messages, settings, admin accounts and the uploaded Word and PDF documents. The web service keeps no files of its own, so it can run on a host without a disk.

The chosen setup is **Render** for the website and **Supabase** for the PostgreSQL database, both on their free plans.

## Current status

Not deployed yet. These steps need the owner or her developer:

1. Create a Supabase account and a Render account (both free, no card needed to start).
2. Follow the steps below.
3. Optionally, register a domain and provide SMTP details for email notifications.

## Why Supabase for the database

Render's own free PostgreSQL is deleted 30 days after it is created (unless upgraded to a paid plan) and has no backups, so it is only fit for trying things out. Supabase's free plan has no time limit. The site only uses Supabase as a PostgreSQL database; its other features (its own sign-in, file storage and so on) are not used. Check both providers' current terms before signing up, as free plans change.

| Part | Plan | Limits to know |
| --- | --- | --- |
| Website on Render | Free web service | Sleeps after a period without visitors; the first visit afterwards takes a little while to wake it. Upgrade to a paid instance to keep it always on. |
| Database on Supabase | Free | 500 MB of database per project (enough for hundreds of studies with their documents). The project is **paused after 7 days without any activity**; a paused project keeps its data but the site cannot reach it until it is restored from the Supabase dashboard. Any visit to the site counts as activity. Upgrading later keeps the same data. |

## Environment variables

See `.env.example` and `render.yaml`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes, in production | Supabase's **Session pooler** connection string, with the database password filled in. Without it the app keeps a local PGlite database in `DATA_DIR` (for development). |
| `DATABASE_CA` | Yes, with Supabase | The text of Supabase's SSL certificate (the downloaded `.crt` file). The connection is encrypted and the server is checked against this certificate. It can be pasted with its line breaks, or on one line with `\n` between lines. |
| `SITE_URL` | Yes, **at build time** | The public address, for example `https://letsgather-bible-study.onrender.com`. Sets canonical links and lets the app trust Render's HTTPS proxy, which form origin checks and per-visitor rate limits depend on. Change it and redeploy when a custom domain is added. |
| `HOST`, `PORT` | Set by `render.yaml` and Render | Where the Node server listens. |
| `NODE_VERSION` | Set by `render.yaml` | Node 24. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | No | Email each contact message to the addresses set under **Site details**. Port 465 uses TLS directly, and other ports use STARTTLS. |
| `DATA_DIR` | No | Only for local development or self-hosting without `DATABASE_URL`: where the local database is kept. |

No secrets are stored in the code. The only secrets are the database connection string, the admin password (typed at a prompt and stored as a hash) and the optional SMTP password.

## Deploying to Render with Supabase

### 1. Create the database on Supabase

1. Sign up at supabase.com and create a project. Choose the region **Central EU (Frankfurt)**, next to the Render region in `render.yaml`. Set a strong database password and keep it somewhere safe.
2. Open **Connect** at the top of the project, choose **Session pooler**, and copy the connection string. It looks like `postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`. Put the database password in place of `[YOUR-PASSWORD]`. If the password contains characters such as `@`, `:` or `/`, choose a password without them, or they break the address.
   - Use the **Session pooler**, not the **Direct connection**: on the free plan the direct address only works over IPv6, which Render does not offer.
3. In **Project Settings**, **Database**, **SSL Configuration**, choose **Download certificate**. Its text is `DATABASE_CA`.

The site creates its tables itself on first start, so nothing else needs doing in Supabase.

### 2. Create the website on Render

1. Push this repository to GitHub (or GitLab).
2. In Render, choose **New** then **Blueprint**, and select the repository. Render reads `render.yaml` and proposes one free web service.
3. When asked for the secret values, set:
   - `DATABASE_URL`: the Supabase session pooler connection string.
   - `DATABASE_CA`: the whole text of the downloaded certificate, from `-----BEGIN CERTIFICATE-----` to `-----END CERTIFICATE-----`.
   - `SITE_URL`: `https://<service name>.onrender.com` (Render shows the address; change it later if you add a domain).
   - SMTP values only if email notifications are wanted.
4. Create the service. Render builds the site and starts it. The first deploy takes a few minutes.

### 3. Create Ermelinda's admin account and copy the content

Render's free plan has no shell, so these run once from a computer with this repository and Node 24, pointed at the Supabase database:

```sh
export DATABASE_URL='postgresql://...session pooler connection string...'
export DATABASE_CA="$(cat prod-ca-2021.crt)"   # the downloaded certificate file

# The existing studies, documents, messages and settings from the earlier version (data/site.db and data/uploads).
node scripts/import-sqlite.ts data

# Ermelinda's admin account. She types her own password at the prompt.
npm run admin -- her-email@example.com "Ermelinda"
```

The import keeps every study's address and refuses to run twice. If there is no earlier content, skip it.

### 4. Check it

Run the smoke tests below against the `onrender.com` address, or `node scripts/smoke.ts https://<address>` for the automated ones.

### Automatic deploys

`.github/workflows/ci-deploy.yml` runs on GitHub Actions for every push and pull request:

1. **Check:** lint, type check, unit and integration tests, production build, then the end-to-end and accessibility tests in Chromium. If a browser test fails, its traces are kept for 7 days under the run's **Artifacts**.
2. **Deploy:** only for a push to `master` (the branch Render serves), and only when every check passed. It asks Render to deploy that exact commit.
3. **Smoke test:** it waits until `/healthz` on the live site reports the new commit, then runs `scripts/smoke.ts`: the database answers, the main pages load, the share picture and security headers are there, the admin area asks for sign-in and unknown pages return 404. A failed run shows in GitHub and is emailed to the repository owner.

Pull requests and other branches are checked but never deployed. The live branch is set in the workflow's `deploy` job.

**Setup, once:**

1. In Render, open the service, **Settings**:
   - **Branch**: `master`, the same branch the workflow deploys.
   - **Auto-Deploy**: set to **Off**. Otherwise Render deploys every push straight away, before the checks have run.
   - **Deploy Hook**: copy the address. Treat it like a password: anyone with it can start a deploy.
   - **Health Check Path**: once a deploy that includes `/healthz` is live (the address answers `{"status":"ok",...}`), set it to `/healthz`, so Render only switches to a new version once it can reach the database. Setting it before then makes Render treat the running site as broken.
2. In GitHub, open the repository, **Settings**, **Secrets and variables**, **Actions**:
   - **New repository secret** `RENDER_DEPLOY_HOOK_URL`: the Deploy Hook address.
   - Optionally, under **Variables**, `SITE_URL`: the live address, if it is not `https://letsgatherbiblestudy.onrender.com`.

To deploy again without a code change, open **Actions**, **Check and deploy**, **Run workflow** on `master`. The database schema is upgraded automatically on start; take a backup before a release that changes it.

Any copy of the site can be checked by hand: `node scripts/smoke.ts https://letsgatherbiblestudy.onrender.com`.

### Keeping the database awake

Supabase pauses a free project after 7 days without activity. `.github/workflows/keep-alive.yml` opens `/healthz` every three days, which queries the database. If the site or database does not answer, the run fails and GitHub emails the repository owner. GitHub stops scheduled workflows in a repository with no activity for 60 days; re-enable it under **Actions** if that happens.

### Adding a domain later

Add the domain in the Render service settings and follow its DNS instructions, then set `SITE_URL` to the new address and redeploy.

## Backups

- **Supabase's** free plan does not include backups that can be restored from its dashboard (paid plans do), so the copy below is the backup. Take one regularly, and always before an update.
- **A copy you keep:** from any computer with the repository, export everything to plain files:

  ```sh
  DATABASE_URL='postgresql://...' DATABASE_CA="$(cat prod-ca-2021.crt)" npm run backup
  ```

  This writes `backups/<date>/` with each table as JSON and every uploaded document as its own file. Keep these copies somewhere safe, away from Render and Supabase.

## Self-hosting with Docker (alternative)

`Dockerfile`, `docker-compose.yml` and `Caddyfile` still work for a small server with Docker. Without `DATABASE_URL` the app keeps its PostgreSQL database (PGlite) in the `/data` volume; set `DATABASE_URL` to use a separate PostgreSQL server instead.

1. Copy the repository to the server, then `cp .env.example .env` and set `SITE_URL`, `DOMAIN` and optionally `DATABASE_URL` and `SMTP_*`.
2. `docker compose up -d --build`. Caddy obtains the HTTPS certificate on first start; ports 80 and 443 must be open.
3. `docker compose exec app npm run admin -- her-email@example.com "Ermelinda"`.
4. Back up with `docker compose exec app npm run backup -- /data/backups/latest`, then copy `/data/backups` off the server.

## Production smoke tests

Run these after every deployment, against the real address:

1. `https://<domain>/` loads over HTTPS, and `http://` redirects to `https://`.
2. `/lets-gather`, `/devotionals` and a published study load. A question link jumps to its answer, and the document downloads.
3. `/search?q=Genesis 1` returns the Genesis study once it is published.
4. Signing in at `/admin` works, and signing out returns to the sign-in page.
5. A test message sent from `/contact` appears under **Messages**, and by email if SMTP is set. Delete it afterwards.
6. `/no-such-page` shows the custom "page not found" page.
7. The response headers include `content-security-policy` and `x-frame-options: DENY`.

## Operational notes

- Rate limits (5 failed sign-ins per 15 minutes, 5 contact messages per hour per visitor) are kept in memory. They reset when the app restarts or wakes from sleep, which suits a single small site.
- Logs go to standard output. View them in the Render dashboard under **Logs** (or `docker compose logs app` when self-hosting). Messages and passwords are never logged.
- The database connection uses a small pool (up to 5 connections), well within the Supabase pooler's free limits.
- If the site shows errors after a quiet week, check whether the Supabase project was paused, and restore it from the Supabase dashboard.
- Uploads are limited to 15 MB each (and 20 MB at the Caddy proxy when self-hosting). They are stored in the database, so they count towards Supabase's 500 MB.

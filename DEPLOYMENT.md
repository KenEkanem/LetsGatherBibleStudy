# Deployment

The site is one Node.js web service plus a PostgreSQL database. Everything is in the database: studies, messages, settings, admin accounts, the logo and the uploaded Word and PDF documents. The web service keeps no files of its own.

The chosen setup is **HCode** (managed app hosting from HostAfrica, Solo plan): the website and its PostgreSQL database both run there, next to each other. The site's address is **www.letsgatherbiblestudy.com**; HCode redirects the bare `letsgatherbiblestudy.com` to it (HCode only serves an app on a subdomain such as www). The content was first kept on Supabase and is copied over once (step 4).

| Part | Limits to know (Solo) |
| --- | --- |
| Website | Always on, runs in South Africa, 512 MB of memory, half a CPU, one copy at a time. **Outgoing email ports are blocked**, so contact messages go to the admin inbox only. |
| Database | PostgreSQL 16, 512 MB of memory, 5 GB of storage to start. Backed up daily between 02:00 and 04:00 (South African time); the **Backups** page shows how many days are kept. |
| Together | The app and the database each count their 512 MB against the plan's 1 GB, so leave both at 512 MB. |

Check HCode's current terms, as plans change.

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `SITE_URL` | **Build arguments** (and Environment variables) | `https://www.letsgatherbiblestudy.com` (also the Dockerfile's default). Read when the site is built: sets canonical links, and only form posts from this address are accepted, so admin sign-in and the contact form only work on it. After changing it, run a full **Deploy** (not Restart or Apply settings, which reuse the last build). |
| `DATABASE_URL` | Environment variables, **Secret** | The database's **Internal connection** address from HCode. Without it the app keeps a local PGlite database in `DATA_DIR` (for development). |
| `DATABASE_CA` | Leave empty on HCode | Only for a database that needs its own certificate, such as Supabase. |
| `HOST`, `PORT` | Set by the Dockerfile | Where the Node server listens (`0.0.0.0`, port 4321). |
| `SMTP_*` | Leave empty on HCode | Email copies of contact messages. HCode blocks the email ports. |
| `DOMAIN`, `DATA_DIR` | Leave empty on HCode | Only for self-hosting with Docker Compose. |

No secrets are stored in the code. The only secrets are the database address, the admin passwords (typed at a prompt and stored as a hash) and the optional SMTP password.

## Deploying to HCode

### 1. Create the project

In HCode, **Create a project** from the GitHub repository (install the HCode GitHub App when asked).

- **Build settings:** App type **Web app**, Build mode **Dockerfile** (HCode finds `./Dockerfile`), Start command **empty**, port **4321**. The port cannot be changed after the first deploy.
- **Details:** untick **Deploy immediately after setup** (the database comes first). Set the variables as in the table above: `SITE_URL` filled in, `DOMAIN`, `SMTP_PORT` and `SMTP_FROM` cleared, the rest empty.
- **Optional settings, Build arguments:** `SITE_URL=https://www.letsgatherbiblestudy.com`, or leave it out to use the Dockerfile's default (the same address). For an existing project this is under **Settings**, **Build configuration**, **Build args**.

### 2. Create the database

1. In the project, **Databases**, **Create database**: name `letsgather`, type **PostgreSQL**. Wait until it shows **Running**.
2. Copy the **Internal connection** address (`postgres://...@db-...:5432/db_letsgather?sslmode=disable`) into the project's environment variable `DATABASE_URL`, marked **Secret**.

### 3. Deploy

Click **Deploy**. The site builds, starts and creates its tables. `https://<HCode address>/healthz` then answers `{"status":"ok",...}`. Admin sign-in only works once the domain points at the site (step 6).

### 4. Copy the content from Supabase (once)

From a computer with this repository and Node 24:

1. In HCode, **Databases**, switch **External access** on, **Create token** with a **1h** expiry, and copy the external address (`postgresql://...:dbt_...@db-letsgather.db.hcode.site:15432/db_letsgather?sslmode=require`).
2. Run:

   ```sh
   SOURCE_DATABASE_URL='<Supabase session pooler address>' \
   SOURCE_DATABASE_CA="$(cat prod-ca-2021.crt)" \
   TARGET_DATABASE_URL='<HCode external address>' \
   node scripts/copy-database.ts
   ```

   It copies users (with their passwords), studies, references, documents, messages, settings and the logo, keeping every id so study addresses stay the same, then prints the number of rows in each table. Supabase is only read. It refuses to copy into a database that already has content, and the copy is all or nothing.
3. Switch **External access** off again.

Keep the Supabase project until the live site has been checked, then it can be deleted.

### 5. Admin accounts

The accounts come across in step 4. To add an admin or reset a forgotten password later, use the same external access, from a computer with this repository:

```sh
export DATABASE_URL='<HCode external address>'
npm run admin -- their-email@example.com "Their Name"   # the password is typed at the prompt
```

HCode's **Run command** cannot answer the password prompt, so this runs from a computer, not in HCode.

### 6. Connect the domain

The domain's DNS is at HostAfrica (name servers `dan1`–`dan4.host-ww.net`).

1. In HCode, **Domains**, **Add domain**: `www.letsgatherbiblestudy.com`. At the DNS provider, add a **CNAME** record `www` → `connect.hcode.site`, and remove any other A, AAAA or CNAME record for `www`.
2. **Add domain** again: `letsgatherbiblestudy.com`. HCode shows an **A** record for `@` (its redirect service) and a **TXT** record proving ownership; add both, and remove the other A records on `@` and any AAAA record. The bare domain then redirects to www (it never serves the site itself).
3. Wait for **Ready** on www and **Redirecting** on the bare domain. HCode issues the HTTPS certificates itself.

The DNS is now on **Cloudflare** (name servers `*.ns.cloudflare.com`). Keep both records **DNS only** (grey cloud), not proxied: HCode's own edge already sits in front of the site, and a proxy in front of it stops HCode renewing certificates.

Then run the smoke tests below.

### Automatic deploys

HCode deploys every push to `master` itself, through its GitHub App. `.github/workflows/ci-deploy.yml` runs on GitHub Actions for every push and pull request:

1. **Check:** lint, type check, unit and integration tests, production build, then the end-to-end and accessibility tests in Chromium. If a browser test fails, its traces are kept for 7 days under the run's **Artifacts**.
2. **Live check:** for a push to `master`, once the checks pass, it runs `scripts/smoke.ts` against the live site: the database answers, the main pages load, the share picture and security headers are there, the admin area asks for sign-in and unknown pages return 404. A Dockerfile build cannot tell which commit it is, so the check waits 10 minutes for HCode's deploy before testing. A failed run shows in GitHub and is emailed to the repository owner.

HCode deploys a push even if the checks fail, so run the tests before pushing to `master` (see `TESTING.md`), and use HCode's one-click rollback if a bad version goes live.

**Setup, once:** in GitHub, **Settings**, **Secrets and variables**, **Actions**, **Variables**, add `SITE_URL` = `https://www.letsgatherbiblestudy.com`. Until it is set, the live check is skipped.

Any copy of the site can be checked by hand: `node scripts/smoke.ts https://www.letsgatherbiblestudy.com`.

## Search engines

- `/sitemap.xml` lists every public page and published study, and `/robots.txt` points to it and keeps crawlers out of `/admin`, `/search`, `/status` and `/healthz`.
- When a public study is published, changed, unpublished or deleted, the site notifies IndexNow (Bing, Yandex and others) in the background. The key is served at `/indexnow.txt`. Only the live build does this, never a local copy.
- **Google Search Console** (once): add `letsgatherbiblestudy.com` as a Domain property, verify it with the TXT record Google gives (in Cloudflare DNS), then submit `https://www.letsgatherbiblestudy.com/sitemap.xml` under **Sitemaps**.
- **Bing Webmaster Tools** (once): import the site from Google Search Console.



- **HCode** backs the database up daily. Restore from **Backups**, **View files & restore** (a restore replaces all current data; HCode takes a safety backup first). **Back up now** takes one on demand, for example before an update.
- **A copy you keep:** from any computer with the repository, export everything to plain files:

  ```sh
  DATABASE_URL='<HCode external address>' npm run backup
  ```

  This writes `backups/<date>/` with each table as JSON, every uploaded document as its own file and the logo. Keep these copies somewhere safe, away from HCode.

## Render (alternative)

`render.yaml` still describes the site as a Render web service with a Supabase database, for moving there later. Render's free plan sleeps without visitors, and Supabase's free plan pauses after 7 days without activity. The earlier Render deploy hook and Supabase keep-alive workflows are in the git history.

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
5. A test message sent from `/contact` appears under **Messages** (and by email if SMTP is set, which it is not on HCode). Delete it afterwards.
6. `/no-such-page` shows the custom "page not found" page.
7. The response headers include `content-security-policy` and `x-frame-options: DENY`.

## Operational notes

- Forms posted from other websites are refused (`src/lib/origin.ts`). A form is accepted when its origin is `SITE_URL` or matches the host it was sent to. Astro's own check is off because HCode's edge does not tell the app that visitors use HTTPS.
- Rate limits (5 failed sign-ins per 15 minutes, 5 contact messages per hour per visitor) are kept in memory. They reset when the app restarts, which suits a single small site; HCode runs one copy of the app.
- Logs go to standard output. View them in the HCode dashboard (or `docker compose logs app` when self-hosting). Messages and passwords are never logged.
- The database connection uses a small pool (up to 5 connections), well within the database's limit of 100.
- If the site shows database errors, check the database's status under **Databases** in HCode, and whether the plan's storage is nearly full.
- Uploads are limited to 15 MB each (and 20 MB at the Caddy proxy when self-hosting). They are stored in the database, so they count towards its storage (5 GB to start).

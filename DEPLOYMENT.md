# Deployment

The site is a single Node.js process plus one data folder: the SQLite database and uploaded documents. It needs a host with a **persistent disk**. Serverless hosts such as Netlify, Vercel and Cloudflare Pages do not keep files between requests, so they are not suitable.

## Current status

Not deployed yet. These steps need the owner:

1. Approve a host and its monthly cost (options below).
2. Register the domain, or confirm one she already owns.
3. Provide SMTP details if contact messages should also arrive by email (optional).

Everything else is prepared and tested: the Docker image definition, HTTPS through Caddy, environment settings, the admin account script and backups.

## Hosting options

| Option | Approximate cost | Notes |
| --- | --- | --- |
| Small VPS (Hetzner, DigitalOcean or similar) with Docker | about $4 to $6 a month | **Recommended.** Uses `docker-compose.yml` as it is. Caddy provides HTTPS automatically. |
| Fly.io machine with a volume | about $2 to $5 a month | Deploy from the `Dockerfile`, mount a volume at `/data`, and let Fly handle HTTPS (Caddy is not needed). |
| Render web service with a disk | about $7 a month or more | Disks need a paid plan. Mount the disk at `/data`. |

Prices change, so check them before signing up.

## Environment variables

See `.env.example`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SITE_URL` | Yes, **at build time** | The public address, for example `https://letsgatherbiblestudy.com`. Sets canonical links. It also lets the app trust the HTTPS proxy, which form origin checks and per-visitor rate limits depend on. |
| `DOMAIN` | With Docker Compose | The domain on its own, for Caddy's certificate. |
| `DATA_DIR` | No (default `./data`, `/data` in Docker) | Where the database and documents are stored. |
| `HOST`, `PORT` | No (`0.0.0.0`, `4321` in Docker) | Where the Node server listens. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | No | Email each contact message to the addresses set under **Site details**. Port 465 uses TLS directly, and other ports use STARTTLS. |

No secrets are stored in the code. The only secrets are the admin password, which is typed at a prompt and stored as a hash, and the optional SMTP password.

## Deploying to a VPS with Docker Compose

1. Create a small Ubuntu or Debian server and install Docker.
2. Point the domain's DNS at the server: an `A` record for the domain and for `www`, plus `AAAA` records if the server has IPv6.
3. Copy this repository to the server, then create the settings file:

   ```sh
   cp .env.example .env
   nano .env   # set SITE_URL, DOMAIN and, optionally, SMTP_*
   ```

4. Build and start:

   ```sh
   docker compose up -d --build
   ```

   Caddy obtains the HTTPS certificate on first start. Ports 80 and 443 must be open.

5. Create Ermelinda's admin account. She types her own password at the prompt:

   ```sh
   docker compose exec app npm run admin -- her-email@example.com "Ermelinda"
   ```

6. Run the smoke tests below.

### Updating

```sh
git pull
docker compose up -d --build
```

The database is upgraded automatically on start. Take a backup first.

## Backups

All content lives in the `app-data` volume (`/data` in the container). To take a consistent copy while the site is running:

```sh
docker compose exec app npm run backup
```

This writes `/data/backups/<date>/` containing `site.db` and `uploads/`. **Copy backups off the server**, for example to a computer or cloud storage:

```sh
docker compose cp app:/data/backups ./backups
```

To restore, stop the app, replace `/data/site.db` and `/data/uploads` with the backup copies, and start it again.

## Production smoke tests

Run these after every deployment, against the real address:

1. `https://<domain>/` loads over HTTPS, and `http://` redirects to `https://`.
2. `/lets-gather`, `/devotionals` and a published study load. A question link jumps to its answer, and the document downloads.
3. `/search?q=Genesis 1` returns the Genesis study once it is published.
4. Signing in at `/admin` works, and signing out returns to the sign-in page.
5. A test message sent from `/contact` appears under **Messages**, and by email if SMTP is set. Delete it afterwards.
6. `/no-such-page` shows the custom "page not found" page.
7. The response headers include `content-security-policy`, `x-frame-options: DENY` and `strict-transport-security`.

## Operational notes

- Rate limits (5 failed sign-ins per 15 minutes, 5 contact messages per hour per visitor) are kept in memory. They reset when the app restarts, which suits a single server.
- Logs go to standard output. View them with `docker compose logs app`. Messages and passwords are never logged.
- Uploads are limited to 15 MB in the app and 20 MB at the proxy.

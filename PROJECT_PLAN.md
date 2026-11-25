# Let's Gather Bible Study: Project Plan

## 1. Current assessment (25 November 2026)

- The repository folder was empty when work began. There was no code, Git history, deployment configuration or design system to preserve.
- No Bible study documents were supplied with the project or found on the development machine. The owner, Ermelinda, will provide two folders of documents (see section 1a).
- Tooling available: Node.js 24 (via nvm), npm, Git, Docker, and Playwright's Chromium.
- No hosting account or deployment credentials were provided. Production deployment preparation is complete, but going live needs owner action (see `DEPLOYMENT.md`).

## 1a. Site sections (confirmed 25 November 2026)

Ermelinda has identified two distinct sections:

1. **Personal Devotion:** her personal Bible studies, organised by Bible book (Genesis, Exodus, Matthew and so on).
2. **Let's Gather Bible Studies:** studies for the Let's Gather ministry, organised by topic. Each topic contains questions, and each question links to its answer. A link to download or open the complete study document appears at the bottom.

The site also needs:
- the Let's Gather email address
- a prayer request email address
- social media links

**Decision:** the content model, CMS fields and page structure stay provisional until both folders have been inspected. Sections 3 and 5 below describe the starting point, not the final design. Work done before then is limited to parts that hold under any model: tooling, the Scripture parser, authentication and the visual foundation.

Questions the folders should answer:
- What a Personal Devotion study looks like: length, headings, Scripture references, file format.
- How a Let's Gather topic is structured: how many questions, whether answers are short or long, whether answers include Scripture references.
- Whether the question and answer text should be published as web pages, or only the downloadable document with the questions listed.
- Whether any material is shared between the two sections.

## 2. Architecture

| Concern | Decision | Reason |
| --- | --- | --- |
| Framework | Astro 7, server rendered (`output: 'server'`) with `@astrojs/node` in standalone mode | Astro was the intended direction. Server rendering is needed for the admin area, search and contact form, and newly published studies appear immediately with no rebuild. |
| Storage | SQLite through Node's built-in `node:sqlite`, one database file in `DATA_DIR` | A single author with modest traffic does not need a database server. There is no native module to compile, and backups are a single file copy. |
| Uploaded files | Stored on disk in `DATA_DIR/uploads` under random names, served through a checked route | No third-party storage cost. Access is controlled by the study's publish status. |
| CMS | Custom admin area at `/admin` built into the same app | Hosted CMS products either cost money or assume Git-based editing. The owner needs structured Scripture fields that generic CMSs do not handle well. |
| Commentary format | Markdown stored in the database, edited with a formatting toolbar and live preview, rendered with `marked` and sanitised with `sanitize-html` | Keeps headings, lists, quotes and emphasis without the owner needing to know Markdown syntax. |
| Word import | `mammoth` (DOCX to HTML) and `turndown` (HTML to Markdown) | Converts the owner's existing documents while keeping headings, paragraphs and lists. The original file can also be attached for download. |
| Authentication | Admin users stored in SQLite with scrypt password hashes. Server-side sessions use random tokens, stored as SHA-256 hashes, in an HttpOnly, SameSite=Lax cookie that is Secure in production. | No third-party auth service is needed. Session tokens cannot be reused from a database leak. |
| CSRF | Astro's built-in `security.checkOrigin` on all form posts, plus the SameSite cookie | Standard protection with no custom token plumbing. |
| Contact form | Messages saved to the database and shown in the admin inbox. Optional email notification through any SMTP server the owner already has. | Works with no paid service. Email is a bonus, not a dependency. |
| Fonts | Astro fonts API, downloaded at build time and self-hosted | No runtime requests to Google and better performance. |
| Hosting | Docker image or plain Node server on any host with a persistent disk | See section 9 for options and costs. |

## 3. Content structure (provisional, pending the folders)

```
users           id, email, name, password_hash, role ('admin'), created_at
sessions        id (sha256 of token), user_id, expires_at, created_at
studies         id, slug, title, summary, body (markdown), status ('draft' | 'published'),
                published_at, created_at, updated_at
study_refs      id, study_id, book (canonical id), start_chapter, start_verse, end_chapter,
                end_verse, is_primary, position, start_key, end_key
topics          id, name, slug
study_topics    study_id, topic_id
documents       id, study_id, original_name, stored_name, mime_type, size, created_at
messages        id, name, email, subject, body, created_at, read_at
settings        key, value   (owner-editable home introduction and About page text)
```

Each study has one primary Scripture reference (book, chapter, starting verse, optional ending verse) and any number of additional references.

## 4. Scripture search

- `src/lib/bible.ts` holds the 66 books of the Protestant canon in order. Each entry has a canonical id, display name, chapter count and common abbreviations (for example `Gen`, `Gn`, `Mt`, `Matt`, `1 Cor`, `1Co`, `I Corinthians`, `First John`, `Song of Songs`, `Psalm`).
- `src/lib/scripture.ts` parses queries into a book plus a range:
  - `Genesis`, `Genesis 3`, `Genesis 3:1`, `Genesis 3:1-15`, `Genesis 3:20-4:7`, `Genesis 3-4`
  - Hyphens, en dashes, a period instead of a colon, and extra spacing are accepted.
  - Single-chapter books (Obadiah, Philemon, 2 John, 3 John, Jude) read `Jude 5` as verse 5.
- Each reference is stored as two integer keys, `chapter * 1000 + verse`. A whole chapter covers verses 0 to 999. Matching is a range-overlap query on the same book: `start_key <= query_end AND end_key >= query_start`. So `Genesis 3:5` finds a study on `Genesis 3:1-15`, and `Genesis 3` finds every study touching chapter 3.
- Results are ordered by how tightly the study's reference fits the query, then by publish date. Only published studies are searched.
- Invalid input (an unknown book, chapter 0, a chapter beyond the book's length, a reversed range) returns a clear message instead of results. Verse numbers are checked against a general maximum of 176 (Psalm 119), not per chapter.
- If the query is not a Scripture reference, the search falls back to words in titles, summaries and commentary, and the results page says which kind of search ran.

## 5. Pages (provisional, pending the folders)

Public: `/` home, `/about`, `/studies` (all studies, paginated), `/studies/[slug]`, `/books` and `/books/[book]`, `/topics` and `/topics/[slug]`, `/search`, `/contact`, `/files/[id]/[name]` downloads, custom 404 and 500 pages.

Admin: `/admin/login`, `/admin` (studies list with status), `/admin/studies/new`, `/admin/studies/[id]` (edit, publish, unpublish, delete, documents, Word import), `/admin/studies/[id]/preview`, `/admin/topics`, `/admin/messages`, `/admin/pages` (home introduction and About text), `/admin/account` (change password).

## 6. Security

- Every `/admin` route except the login page is protected in middleware and redirects to login. Admin data and file handlers check the session again on the server.
- Drafts are never returned by public queries. Preview pages and draft documents require a session.
- Login attempts and contact submissions are rate limited per IP address in memory. The contact form also has a honeypot field.
- All input is validated on the server, with length limits and allowed values.
- Commentary HTML is sanitised against a strict allowlist. Astro escapes all other output.
- Uploads: PDF and DOCX only, checked by file signature as well as extension, 15 MB limit, stored under random names outside the public folder, served with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- Security headers are set in middleware: Content Security Policy, frame denial, referrer policy, nosniff.
- Secrets live only in environment variables. `.env.example` contains placeholders only.
- `npm audit` runs as part of the quality checks.

## 7. Testing strategy

- **Unit (Vitest):** Scripture parser, range matching, slug and text utilities, validation, Markdown sanitising.
- **Integration (Vitest, temporary database):** study create, edit, publish, unpublish and delete; draft visibility; topics; search; authentication, sessions and expiry; contact messages; document validation and storage; Word import.
- **End to end (Playwright, Chromium, built production server):** visitor navigation, browsing by book and topic, Scripture search, opening studies, mobile navigation, contact form, admin login, creating and publishing a study, editing, unpublishing, deleting, access control for drafts and admin routes, 404 page, accessibility smoke checks, console errors and broken internal links.
- **Quality:** `astro check` (TypeScript), ESLint, production build, `npm audit`.

Details and commands are in `TESTING.md`.

## 8. Implementation stages

1. Project setup: tooling, lint, type checks, test runners, Git.
2. Bible book data and Scripture parser, with unit tests.
3. Database layer: schema, migrations, studies, topics, references, search, with integration tests.
4. Authentication and sessions, middleware, security headers.
5. Design system and public site: layout, typography, navigation, all public pages, empty and error states.
6. Admin area: studies editor, preview, publishing workflow, topics, pages, account.
7. Documents: upload, validation, download, Word import.
8. Contact form and admin inbox, optional SMTP notification.
9. End-to-end tests, accessibility, console and link checks.
10. Production setup: Dockerfile, admin creation script, backup guidance, documentation.
11. Independent review pass and fixes.

## 9. Deployment strategy

The app is one Node process plus a data folder (SQLite file and uploads). It needs a host with a persistent disk.

| Option | Approximate cost | Notes |
| --- | --- | --- |
| Small VPS (Hetzner, DigitalOcean and similar) running Docker with Caddy for HTTPS | about $4 to $6 a month | Most control. Caddy obtains HTTPS certificates automatically. Recommended. |
| Fly.io machine with a volume | about $2 to $5 a month | Simple deploys from the Dockerfile. |
| Render web service with a persistent disk | about $7 a month or more | Disks need a paid plan. |

Serverless hosts (Netlify, Vercel, Cloudflare Pages) are not suitable as they stand because they have no persistent disk for SQLite and uploads.

No service will be purchased or deployed without the owner's approval.

## 10. Risks and outstanding decisions

- **Hosting choice and cost:** needs owner approval. Everything up to that point is prepared.
- **Content model:** blocked until Ermelinda's two folders are inspected.
- **Contact details:** the Let's Gather email, prayer request email and social media links are still needed.
- **Owner content:** no About text was supplied. The About page and home introduction are editable in the admin area. Until the owner writes them, they show a short neutral description of the site.
- **Email notifications:** optional. They need SMTP details from an email account the owner already has.
- **Verse validation:** verse numbers are checked against a general maximum rather than the exact length of each chapter. A reference such as `Genesis 3:40` is accepted but simply finds no studies.
- **Bible translation text:** the site does not display Scripture text itself, which avoids licensing issues. Studies quote whatever translation the author uses.
- **Backups:** the owner or host must back up `DATA_DIR`. `DEPLOYMENT.md` gives a simple command.

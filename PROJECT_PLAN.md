# Let's Gather Bible Study: Project Plan

## 1. Current assessment (25 November 2026)

- The repository folder was empty when work began. There was no code, Git history, deployment configuration or design system to preserve.
- The owner, Ermelinda, supplied her documents in `ErmelindaContent/` (see section 1b).
- **Status:** the website, admin area and tests are built and passing. It is not deployed yet, because hosting needs the owner's approval (section 10).
- Tooling available: Node.js 24 (via nvm), npm, Git, Docker, and Playwright's Chromium.
- No hosting account or deployment credentials were provided. Production deployment preparation is complete, but going live needs owner action (see `DEPLOYMENT.md`).

## 1a. Site sections (confirmed 25 November 2026)

Ermelinda has identified two distinct sections:

1. **Let's Gather Devotionals:** Bible studies uploaded book by book (Genesis, Exodus, Matthew and so on). Each study covers a chapter and explains its key verses.
2. **Let's Gather:** extensive Bible commentaries organised by topic, such as Anxiety or Divine Direction. Each topic contains questions, and each question links to its answer. A link to download or open the complete study document appears at the bottom.

(Clarified by Ermelinda on 20 November 2026: "Where it says Let's Gather you will find extensive Bible commentaries" and "the devotional section is where Bible studies will be uploaded book by book with explanation of key verses".)

The site also needs:
- the Let's Gather email address
- a prayer request email address
- social media links

The content model was settled after the documents were inspected (sections 1b and 1c).

## 1b. What the documents show (inspected 25 November 2026)

Source folder: `ErmelindaContent/` (kept out of Git).

| Folder | Files |
| --- | --- |
| Bible commentaries, by book | 1 Word document: Genesis Chapter 1 |
| Bible Studies, by theme or topic | 12 Word documents, 11 distinct studies (Ruach Hakodesh appears twice) |
| Loose files | `Website_s cover image.png`: an open Bible above the Earth at night. `design inspo.jpeg`: a warm, cream-coloured site with large serif headings and a gold italic accent. `inspo.jpeg`: a Bible reading app with the Scripture text beside the commentary. |

**Shared pattern.** Every document, including Genesis, follows the same shape:

1. Title and session date (for example `11.02.2026`)
2. "Let's Gather Bible Study" welcome and introduction
3. Main Scripture (sometimes several)
4. A numbered list of leading questions
5. An answer for each question
6. Sometimes a conclusion

Four studies are split into parts, and each part has its own main Scripture and questions: Becoming a Wife (2), Conviction vs Condemnation (2), Heaviness of Heart (2), The Misuse of Ruach Hakodesh (6).

**How answers are marked varies.** Genesis uses verse headings ("Verses 11–12"). The Name of Jesus repeats each question in italics above its answer. Vulnerability uses numbered points. None of the documents link questions to answers. The website has to create those links, and the content must be stored as structured question and answer pairs rather than one long block of text.

**Quality issues for Ermelinda:**
- *The True Disciple* opens with a rough transcription of handwritten notes ("LET'S QUOTE BLUE STUDY", "MATTEO", several "[unclear]" gaps). It needs a corrected version before publishing.
- *The Misuse of Ruach Hakodesh* has two versions. The file ending "(1)" is a lightly edited copy with proper headings. One version must be chosen.
- File names start with "Copia de". Downloads will use clean names.
- The documents contain no author metadata, comments or tracked changes, so the originals are safe to offer for download.

## 1c. Content model (matches Ermelinda's brief of 18 November 2026)

Ermelinda's own words: "Within each topic, publish the questions related to it first. With each question, post a link or access to the answer of the question. Link access to the full document at the bottom." Each Let's Gather document is therefore one topic page. The model below follows that.

A **study** has:
- section: Let's Gather (`gathering`) or Devotionals (`devotion`)
- topic (Let's Gather): a short name such as Anxiety. The Let's Gather page lists topics A to Z, and the title is used when no topic is given.
- title, web address (slug), session date, summary
- Scripture references (structured, as in section 4). For Devotionals, the first reference sets the book and chapter.
- introduction (formatted text)
- one or more **parts**. Each part has an optional title, its own main Scripture, an introduction, notes shown before the answers, and an ordered list of **questions**. Each question has optional key verses (for example "Verses 11–12") and its own answer (formatted text). A devotional whose questions all have key verses is presented as a list of key verses, each linking to its explanation. A question with no answer is shown as a reflection question, without a link.
- conclusion (formatted text, optional)
- documents for download
- status: draft or published

Each Let's Gather study is its own topic, so there is no separate topics table. If Ermelinda later wants to group studies under broader themes, a topics table can be added without changing the studies.

Public study page: introduction, then the numbered questions as links. Each link jumps to its answer, and each answer has a "Back to questions" link. The download link sits at the bottom. Devotionals use the same layout, led by their key verses.

Word import: the admin uploads a .docx and the importer fills the form. It detects the title, date, main Scripture and leading questions, then matches answers where the document makes this clear (a repeated question, a verse heading, or a number). Ermelinda checks each question's answer box before publishing. Text the importer cannot place goes into the introduction or into "Notes before the answers" for her to move, so nothing is lost. Tested against her 13 documents, about 90% of answers were matched automatically.

Decisions needed from Ermelinda are listed in section 10.

## 2. Architecture

| Concern | Decision | Reason |
| --- | --- | --- |
| Framework | Astro 7, server rendered (`output: 'server'`) with `@astrojs/node` in standalone mode | Astro was the intended direction. Server rendering is needed for the admin area, search and contact form, and newly published studies appear immediately with no rebuild. |
| Storage | PostgreSQL: Supabase's free plan in production, connected with `pg` through its session pooler and checked against its certificate; PGlite (PostgreSQL inside Node) for local development and tests | Render's free web services have no disk, and its free PostgreSQL is deleted after 30 days. Supabase's free plan has no time limit. PGlite keeps development and tests free of any database server while running the same SQL. |
| Uploaded files | Stored in the database (`BYTEA`), served through a checked route | The web service needs no disk or separate file storage. Access is controlled by the study's publish status. |
| CMS | Custom admin area at `/admin` built into the same app | Hosted CMS products either cost money or assume Git-based editing. The owner needs structured Scripture fields that generic CMSs do not handle well. |
| Commentary format | Markdown stored in the database, edited with a formatting toolbar and live preview, rendered with `marked` and sanitised with `sanitize-html` | Keeps headings, lists, quotes and emphasis without the owner needing to know Markdown syntax. |
| Word import | `mammoth` (DOCX to HTML) and `turndown` (HTML to Markdown) | Converts the owner's existing documents while keeping headings, paragraphs and lists. The original file can also be attached for download. |
| Authentication | Admin users stored in the database with scrypt password hashes. Server-side sessions use random tokens, stored as SHA-256 hashes, in an HttpOnly, SameSite=Lax cookie that is Secure in production. | No third-party auth service is needed. Session tokens cannot be reused from a database leak. |
| CSRF | Astro's built-in `security.checkOrigin` on all form posts, plus the SameSite cookie | Standard protection with no custom token plumbing. |
| Contact form | Messages saved to the database and shown in the admin inbox. Optional email notification through any SMTP server the owner already has. | Works with no paid service. Email is a bonus, not a dependency. |
| Fonts | Astro fonts API, downloaded at build time and self-hosted | No runtime requests to Google and better performance. |
| Hosting | Docker image or plain Node server on any host with a persistent disk | See section 9 for options and costs. |

## 3. Content structure

```
users        id, email, name, password_hash, created_at
sessions     id (sha256 of token), user_id, expires_at, created_at
studies      id, section, slug, title, summary, session_date, intro, parts (JSON), conclusion,
             status ('draft' | 'published'), published_at, created_at, updated_at
study_refs   id, study_id, position, book, start_chapter, start_verse, end_chapter, end_verse,
             start_key, end_key
documents    id, study_id, name, stored_name, mime_type, size, created_at
messages     id, kind ('general' | 'prayer'), name, email, body, created_at, read_at
settings     key, value  (Let's Gather email, prayer email, social links, home and About text)
```

Parts and questions are stored as JSON in the study row because they are always read and saved together with the study. Migrations run automatically on start (`src/lib/db.ts`).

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

## 5. Pages

Public: `/` home, `/lets-gather` and `/lets-gather/[slug]`, `/devotionals`, `/devotionals/[book]` (chapters in order) and `/devotionals/[book]/[slug]`, `/search`, `/about`, `/contact`, `/files/[id]/[name]` downloads, and custom 404 and 500 pages.

Admin: `/admin/login`, `/admin` (studies by section and status), `/admin/studies/new` (Word import or blank study), `/admin/studies/[id]` (editor, publish, unpublish, documents), `/admin/studies/[id]/preview`, `/admin/studies/[id]/delete` (confirmation), `/admin/messages`, `/admin/settings` (site details) and `/admin/account` (password).

## 6. Security

- Every `/admin` route except the login page is protected in middleware and redirects to login. Admin data and file handlers check the session again on the server.
- Drafts are never returned by public queries. Preview pages and draft documents require a session.
- Failed sign-ins and contact submissions are rate limited per visitor address in memory. Behind the HTTPS proxy, the visitor address comes from `X-Forwarded-For`, which is trusted only for the domain in `SITE_URL`. The contact form also has a hidden field that catches spam bots.
- All input is validated on the server, with length limits and allowed values.
- Commentary HTML is sanitised against a strict allowlist. Astro escapes all other output.
- Uploads: PDF and DOCX only, checked by file signature as well as extension, 15 MB limit, stored under random names outside the public folder, served with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- Security headers are set in middleware: Content Security Policy, frame denial, referrer policy, nosniff.
- Secrets live only in environment variables. `.env.example` contains placeholders only.
- `npm audit` runs as part of the quality checks.

## 7. Testing strategy

- **Unit (Vitest):** Scripture parser, range matching, slug and text utilities, validation, Markdown sanitising.
- **Integration (Vitest, temporary database):** study create, edit, publish, unpublish and delete; draft visibility; search; authentication, sessions and expiry; contact messages; document validation and storage; Word import.
- **End to end (Playwright, Chromium, built production server):** visitor navigation, browsing by book and topic, Scripture search, opening studies, mobile navigation, contact form, admin login, creating and publishing a study, editing, unpublishing, deleting, access control for drafts and admin routes, 404 page, accessibility smoke checks, console errors and broken internal links.
- **Quality:** `astro check` (TypeScript), ESLint, production build, `npm audit`.

Details and commands are in `TESTING.md`.

## 8. Implementation stages

1. Project setup: tooling, lint, type checks, test runners, Git.
2. Bible book data and Scripture parser, with unit tests.
3. Database layer: schema, migrations, studies, references, search, with integration tests.
4. Authentication and sessions, middleware, security headers.
5. Design system and public site: layout, typography, navigation, all public pages, empty and error states.
6. Admin area: studies editor, preview, publishing workflow, site details, account.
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
- **Questions for Ermelinda** (none of them change the structure):
  - Which Ruach Hakodesh version should be published?
  - Can she send a corrected version of The True Disciple?
  - Should session dates be shown publicly?
  - The cover image is used on the home page below the heading, framed by the light page. Is she happy with that?
  - The home page headline ("God’s word lights up my path") and short section descriptions were written for the design and need her approval.
  - Does `inspo.jpeg` point to the reading layout (Scripture beside commentary), or only the visual feel? Showing Bible text on the site would need a translation licensed for web use.
- **Contact details:** social media links are still needed. Ermelinda asked for a Let's Gather email to be created, plus a prayer request email. These need a domain first. Options:
  - Free forwarding (for example Cloudflare Email Routing): hello@ and prayer@ addresses on her domain that forward to an inbox she already has. Cost: free. Replies come from her existing address unless sending is set up separately.
  - Zoho Mail free plan: real mailboxes on her domain, up to 5 users. Cost: free, with limited features.
  - Google Workspace: full mailboxes. Cost: about $7 per user per month.
  - Two free Gmail accounts: no domain needed, but the addresses look less official.
  Recommended: free forwarding for prayer@, and Zoho Mail free for the main Let's Gather address so she can reply from it.
- **Owner content:** no About text was supplied. The About page and home introduction are editable in the admin area. Until the owner writes them, they show a short neutral description of the site.
- **Email notifications:** optional. They need SMTP details from an email account the owner already has.
- **Verse validation:** verse numbers are checked against a general maximum rather than the exact length of each chapter. A reference such as `Genesis 3:40` is accepted but simply finds no studies.
- **Bible translation text:** the site does not display Scripture text itself, which avoids licensing issues. Studies quote whatever translation the author uses.
- **Backups:** the owner or host must back up `DATA_DIR`. `DEPLOYMENT.md` gives a simple command.

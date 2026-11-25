# Let's Gather Bible Study

The website for Let's Gather Bible Study. It has two sections:

- **Let's Gather:** studies from the group's gatherings, one topic each.
- **Personal Devotion:** personal studies, arranged by book of the Bible.

Every study opens with its leading questions. Each answered question links to its answer, and the full study document can be downloaded at the end. Visitors can search by Scripture reference (for example `Genesis 3:1-15`) or by word, and can send a message or prayer request.

The owner manages everything from the admin area at `/admin`. She can upload a Word document to fill in a study automatically, edit it, preview it, and publish or unpublish it.

## How it is built

| Part | Choice |
| --- | --- |
| Framework | Astro 7, rendered on the server with the Node adapter |
| Storage | SQLite (built into Node 24) plus a folder of uploaded documents, both in `DATA_DIR` |
| Admin sign-in | Email and password (scrypt hashes) with server-side sessions |
| Formatted text | Markdown, rendered with `marked` and cleaned with `sanitize-html` |
| Word import | `mammoth` and `turndown` |
| Contact email | Optional, through any SMTP account (`nodemailer`) |

The main code lives in a few places:

- `src/lib/scripture.ts` and `src/lib/bible.ts`: Scripture reference parsing and matching
- `src/lib/studies.ts`: storing, publishing, listing and searching studies
- `src/lib/importDocx.ts`: reading Word documents into questions and answers
- `src/pages/`: the public pages, with the admin area under `src/pages/admin/`

The cover image is served from `public/images` in three pre-sized versions, so the server never resizes images on request.

`PROJECT_PLAN.md` explains the decisions behind this design.

## Development

Requirements: Node.js 24 or later (`nvm use` reads `.nvmrc`).

```sh
npm install
npm run admin -- you@example.com "Your Name"   # create an admin account (asks for a password)
npm run dev                                     # http://localhost:4321
```

Data is stored in `./data` unless `DATA_DIR` is set. That folder is not tracked by Git.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production into `dist/` |
| `npm start` | Run the production build |
| `npm run check` | TypeScript and Astro checks |
| `npm run lint` | ESLint |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | End-to-end tests (run `npm run build` first) |
| `npm run admin -- <email> [name]` | Create an admin, or set a new password for an existing one |
| `npm run backup [-- <folder>]` | Copy the database and documents while the site is running |

Testing is described in `TESTING.md`, and going live in `DEPLOYMENT.md`.

## Owner's guide

1. Sign in at `/admin`.
2. Choose **Add a study**. Upload the Word document, and pick **Let's Gather** or **Personal Devotion**.
3. The study opens as a draft with its title, date, main Scripture, questions and answers filled in, and the document attached for download. Read each question and answer, because some documents do not restate the question above its answer. Anything the import could not place is in the introduction or in **Notes before the answers**.
4. For Personal Devotion, check **Scripture references**. The first reference decides which book the study is listed under.
5. Choose **Save and preview** to see the study as visitors will. Then choose **Publish**.
6. **Unpublish** hides a study without losing it. **Delete study** removes it permanently, after asking you to confirm.
7. **Site details** holds the Let's Gather email, the prayer request email, social media links, the home page introduction and the About page.
8. **Messages** lists everything sent through the contact page.

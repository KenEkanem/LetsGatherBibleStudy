# Testing

## Running the checks

```sh
npm run check      # TypeScript and Astro diagnostics
npm run lint       # ESLint
npm test           # unit and integration tests (Vitest)
npm run build
npm run test:e2e   # end-to-end tests (Playwright, Chromium) against the production build
npm audit
```

Before the first end-to-end run, install the browser with `npx playwright install chromium`.

## What is covered

### Unit tests (`tests/unit`)

- **Scripture parser and matching:** the brief's example references, abbreviations (`Gen`, `Mt`, `1 Cor`, `First John`), single-chapter books (`Jude 5`), ranges across chapters, invalid input (unknown book, chapter out of range, reversed ranges), overlap rules, and formatting round trips. Bible data is checked against the standard totals of 66 books, 929 Old Testament chapters and 260 New Testament chapters.
- **Text utilities:** web addresses, title casing of all-capital headings, Markdown rendering, and removal of scripts, event handlers and `javascript:` links.
- **Word import:** detection of titles, dates, parts, main Scripture, question lists with or without a label, questions restated above answers, verse headings and overviews of every part's questions.
- **Editor form:** reading nested parts and questions.

### Integration tests (`tests/integration`)

These run against a fresh in-memory PostgreSQL database for every test (PGlite: real PostgreSQL running inside Node), so they need no database server.

- Creating, editing, publishing, unpublishing and deleting studies. This includes draft visibility, unique addresses, and keeping the address of a renamed published study.
- Publishing rules: questions are required, and so is a Bible book for Devotionals. Topics group Let's Gather studies A to Z, and key verses are kept per question.
- Listing by book and by date.
- Scripture search ranking, and word search over published studies only.
- Authentication: password hashing, session expiry, sign out, and all sessions ending when the password changes.
- Documents: file type checks by content, size limits, tidy names, draft access, and file removal.
- Contact messages and site details.
- Importing each of the owner's Word documents into a valid draft. This test runs only when `ErmelindaContent/` is present, because those documents are kept out of Git.

### End-to-end tests (`tests/e2e`)

These use the production build with a fresh data folder:

- Admin pages redirect visitors to sign in, and wrong passwords are refused.
- Form posts from another site are rejected.
- The owner writes a study: formatting button, adding and reordering questions, draft, preview, publish, and uploading a valid and an invalid document.
- Visitors read a study: questions first, links to answers, reflection questions without links, and the download.
- Devotionals: publishing rules, filing under the book, the book's page, and key verses leading to their explanations.
- Scripture search: matches, passages with no study yet, invalid references, and word search.
- Contact form: validation, prayer request confirmation, and the admin inbox.
- Site details shown in the footer, on the Contact page and on the About page.
- Editing, unpublishing (the study page returns 404) and deleting with confirmation, then signing out.
- Mobile navigation, with no sideways scrolling at 390 pixels wide.
- 404 pages for unknown addresses, books and files.
- Accessibility with axe (WCAG 2.1 AA) on every public page, every internal link returning 200, and the security headers.
- No browser console errors.

## Latest results (25 November 2026)

| Check | Result |
| --- | --- |
| `npm run check` | 0 errors, 0 warnings |
| `npm run lint` | No problems |
| `npm test` | 129 passed |
| `npm run test:e2e` | 14 passed |
| `npm audit` | 0 vulnerabilities |
| Production-style run | Clean install, `SITE_URL` build and pruned production dependencies. Pages, images, fonts, Secure cookie, proxy headers and Word import all checked by hand. |

An independent review was also carried out (security, access control, data handling and the production setup). Its findings were fixed, and regression tests were added for each one. The fixes are listed in `CHANGELOG.md`.

Not yet verified: the Docker image build (Docker needs administrator rights on the development machine) and a real deployed address.

### Testing against a PostgreSQL server

By default the end-to-end tests use a local PGlite database. To run them against a real PostgreSQL server instead, for example a spare Supabase project, set `DATABASE_URL` to an **empty** database before `npm run test:e2e`. The tests create an admin account and studies in it, so never point them at the live database.

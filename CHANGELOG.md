# Changelog

## Unreleased

### Changed

- The database is now PostgreSQL, ready for Render with Supabase: Supabase in production through `DATABASE_URL`, with the server checked against Supabase's certificate in `DATABASE_CA`, and PGlite (PostgreSQL inside Node) for development and tests. Uploaded documents are stored in the database, so the web service needs no disk. `render.yaml` describes the Render service, and DEPLOYMENT.md has the steps.
- `node scripts/import-sqlite.ts` copies content from the earlier SQLite version, keeping every study's address. `npm run backup` now exports each table as JSON and each document as a file.
- Baby Blue, built on the owner's colour #95B9C7, is now the main theme. Study pages read on white with Baby Blue accents.
- The White theme was retired; visitors who had chosen it get Baby Blue. Warm keeps its soft cream pages and Dark its dark pages, both with Baby Blue accents. Colours are listed in docs/THEMES.md.
- All theme colours now come from one set of named colours, so the home and About banners, the admin avatar and the footer sunrise follow the chosen theme.

### Added

- Automatic deploys: GitHub Actions checks every push and pull request (lint, types, unit, integration, end-to-end and accessibility tests), deploys `ux-postgres` to Render only when everything passes, then waits for the new version and checks the live site with `scripts/smoke.ts`. Set up in DEPLOYMENT.md, "Automatic deploys".
- `/healthz` answers whether the site and its database work, with the deployed commit. Render uses it as its health check.
- A scheduled visit every three days keeps the free Supabase database from pausing.
- Shared links show a preview picture (Open Graph and X card tags, with a 1200 by 630 image).
- Public website:
  - Home page.
  - Let's Gather commentaries by topic, and Devotionals by book and chapter.
  - Study pages with leading questions that link to their answers, and downloads at the end.
  - Scripture reference and word search, About, Contact with prayer requests, and custom 404 and 500 pages.
- Admin area:
  - Sign-in, and Word document import that fills in questions and answers.
  - A study editor with parts, questions, a formatting toolbar, preview, publish and unpublish.
  - Document uploads and deletion with confirmation.
  - A message inbox, site details (emails, social links, home and About text) and password changes.
- Scripture parser covering all 66 books and common abbreviations, with range matching.
- Security: server-side sessions, scrypt password hashes, origin checks on forms, a content security policy, security headers, file checks by content, and rate limits on sign-in and contact.
- Deployment: Dockerfile, Docker Compose with Caddy for HTTPS, `.env.example`, a command to create admin accounts, and backups.
- Unit, integration and end-to-end tests, including accessibility checks.

### Fixed (independent review, 25 November 2026)

- A date that does not exist (such as 31 February) could break public pages. Dates are now checked properly, and an unreadable date is never shown.
- Choosing Unpublish or Publish with an error in the form could change the study's status without saving. Saving and the status change now happen together, or not at all.
- Visitors could make the server resize images on demand. The cover image is now prepared ahead of time.
- Word search matched words used only in how studies are stored (such as "answer"). It now searches only the text visitors can read.
- A Word document starting with a long paragraph failed to import, with a misleading message. It now imports, and any other problem is shown in plain words.
- Unreadable form submissions now get a "bad request" reply instead of a server error.
- Contact emails are sent in the background with short timeouts, and always over an encrypted connection.
- Published study addresses no longer change after renaming. Old links to a study that moved book or section now redirect.
- "Jude 1" and similar references to single-chapter books now mean the whole book.
- Empty parts are no longer shown, and renamed ZIP files are no longer accepted as Word documents.

### Changed (Ermelinda's clarification, 20 November 2026)

- The second section is now **Devotionals** (`/devotionals`): studies book by book and chapter by chapter, led by the key verses of each chapter.
- Questions can name the **key verses** they explain. The Word import fills these from headings such as "Verses 11–12".
- Let's Gather studies have a short **topic**, and the Let's Gather page lists topics A to Z.

### Changed (redesign, 26 November 2026)

- New look based on the owner's references:
  - The site sits in a rounded, frosted shell over the night-sky cover image.
  - A sidebar holds the navigation, and a search bar runs across the top (press `/` to jump to it).
  - Content uses white cards and pill buttons, with Instrument Serif headings over Inter text.
- Study pages read like a reading app. The questions or key verses are a sticky list of cards beside the reading panel, and the one being read is highlighted.
- Home page: a golden hero card with the cover image, then topic and book cards. The Let's Gather page lists topic cards A to Z.
- The admin area shares the shell:
  - A dashboard with counts, study cards and a message badge.
  - A profile card in the sidebar.
  - Editor panels and a floating save bar.
- The end-to-end test server now uses port 4399.

### Changed (layout refinements, 26 November 2026)

- Fluent design pieces:
  - The Segoe UI Variable font stack.
  - Fluent System Icons through astro-icon. Only the icons in use are bundled.
  - The Let's Gather warm and gold palette is kept.
- The night-sky page background and the floating frame are removed.
- The sidebar collapses to an icon rail. It remembers the choice, starts as a rail on tablets, and opens as a drawer on phones.
- About, Contact and a shorter search box now sit in the middle of the top bar. The sidebar keeps Home, Let's Gather and Devotionals.
- Study pages are centred, with a closer outline. On tablets and phones the outline folds into an "In this study" panel, so the reading comes first.
- The logo is a shared icon (`src/icons/mark.svg`) instead of three inline copies.
- The home page opens with the cover image as a full-width hero, with the heading, introduction and buttons laid over it.
- Cards on phones are compact, with no fixed height, tighter spacing and slightly wider page margins.
- Let's Gather topics and Devotional books are small cards, designed mobile first. Two cards fit per row on phones, rising to five on wide screens. Each card shows an initial, the name, the main Scripture reference and the question count.
- A theme switch in the top bar offers White (the default, or Dark when the device prefers it), Warm (the earlier cream) and Dark. The choice is remembered and applied before the page paints. Every colour now comes from theme tokens.
- Study pages follow a clean article layout, based on the slothUI reference:
  - A centred header with the date, title, summary and Scripture pills.
  - Each part's questions or key verses in a box that folds on phones.
  - The reading text directly on the page, with pull quotes.
  - A gold conclusion callout, the download card, and More studies at the end.
- Study reading text is justified, with hyphenation, on tablets and desktops. On desktop the leading questions or key verses return to a sticky column on the left, with the current one highlighted.

## Branch `one-page` (26 November 2026)

- The public site is a plain website rather than an app. A sticky top header holds the logo, the main links on desktop and a hamburger menu. The menu is a native dialog with navigation, search, prayer requests and the theme switch.
- The home page is one long page:
  - A full-width banner with the cover image, headline and search.
  - Let's Gather topics and Devotionals as hairline-grid tiles.
  - About.
  - Contact tiles, after the reference layout.
- No rounded corners anywhere. Borders replace soft shadows. Headings use bold Plus Jakarta Sans, self-hosted.
- No decorative arrows on cards or links, and no automatic hyphenation. Breadcrumbs use plain slashes.
- Study pages gain breadcrumbs and a question icon on the question list. The sticky question column and jump links now clear the sticky header.
- The admin keeps its collapsible sidebar, restyled square.

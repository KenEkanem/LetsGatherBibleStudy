# Changelog

## Unreleased

### Added

- Public website:
  - Home page.
  - Let's Gather studies by topic and Personal Devotion studies by book of the Bible.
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

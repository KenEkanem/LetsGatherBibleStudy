# Let's Gather Bible Study

A Bible study website with topic-based commentaries and book-by-book devotionals. Visitors can browse or search studies, download them, and send messages or prayer requests. An admin area supports importing, editing, and publishing studies.

## Development

Requires Node.js 24 or later (`nvm use`). Start the development server in the background:

```sh
npm install
npm run dev -- --background
```

The site runs at <http://localhost:4321>. Without `DATABASE_URL`, development uses a local PGlite database in `./data/pglite`.

For available commands and setup details, see `package.json`, [TESTING.md](TESTING.md), and [DEPLOYMENT.md](DEPLOYMENT.md).

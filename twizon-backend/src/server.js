// server.js — entry point for running this backend as a traditional
// long-running Node server (Render, Railway, Fly.io, a VPS, or local dev).
// NOT used on Vercel — Vercel invokes api/index.js instead, which reuses the
// same router from src/app.js without ever calling .listen().
//
// The listen()/db.ready side effects are guarded behind require.main so that
// merely `require()`-ing this file (e.g. if some zero-config platform
// heuristic ever imports it by mistake, instead of api/index.js) is a no-op
// rather than a crash — only running it directly as `node src/server.js`
// actually starts the server.
'use strict';

if (require.main === module) {
  const http = require('http');
  const db = require('./database');
  const router = require('./app');

  const PORT = process.env.PORT || 3001;
  const server = http.createServer((req, res) => router.handle(req, res));

  db.ready
    .then(() => {
      server.listen(PORT, () => {
        console.log(`Twizon backend listening on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to initialize database:', err);
      process.exit(1);
    });
}

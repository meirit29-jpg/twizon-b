// app.js — builds and returns the configured router (routes registered, no
// server started). Shared by both:
//   - src/server.js      (traditional long-running host: Render/Railway/Fly/VPS)
//   - api/index.js       (Vercel serverless function entry point)
// Keeping this separate from "who calls .listen()" is what makes the same
// route code work on both a persistent server and a serverless platform.
'use strict';
const Router = require('./router');
const db = require('./database');

const router = new Router();

router.get('/', ({ json }) => json(200, {
  ok: true,
  service: 'twizon-backend',
  version: '0.1.0',
  docs: 'See API.md for endpoints.'
}));

router.get('/api/health', ({ json }) => json(200, { ok: true, service: 'twizon-backend', time: new Date().toISOString() }));

require('./routes/organizations')(router, db);
require('./routes/staff')(router, db);
require('./routes/customers')(router, db);
require('./routes/equipment')(router, db);
require('./routes/calls')(router, db);
require('./routes/parts')(router, db);
require('./routes/reports')(router, db);
require('./routes/attendance')(router, db);

module.exports = router;

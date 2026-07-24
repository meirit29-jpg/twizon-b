// api/index.js — Vercel serverless function entry point. This is what Vercel
// actually invokes on every request (per vercel.json's catch-all rewrite).
//
// Unlike src/server.js, this file never calls .listen() — Vercel's runtime
// owns the HTTP lifecycle and just calls this exported function with
// (req, res) on each invocation, the same shape Node's http module uses.
//
// db.ready is awaited on every invocation: on a warm container it's already
// resolved (near-instant), on a cold start it applies the schema first.
'use strict';
const db = require('../src/database');
const router = require('../src/app');

module.exports = async (req, res) => {
  await db.ready;
  await router.handle(req, res);
};

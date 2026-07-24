// db/index.js — selects the active database adapter and applies the schema.
//
// Driver selection, in order of precedence:
//   1. DB_DRIVER env var, if set explicitly ("sqlite" or "postgres")
//   2. Otherwise: postgres, IF a connection string is present (DATABASE_URL,
//      or the POSTGRES_URL / POSTGRES_PRISMA_URL / POSTGRES_URL_NON_POOLING
//      variables Vercel's Postgres/Neon integration auto-injects)
//   3. Otherwise: sqlite (local file, for local development only — does NOT
//      work on Vercel or other serverless hosts; see README "Deploying to
//      Vercel" section)
//
// Every route file does `require('../database')` and calls db.get/db.all/db.run/
// db.exec/db.transaction — the exact same calls regardless of which driver is
// active. See adapter-interface.js for the contract both adapters implement.
'use strict';
const path = require('path');
const fs = require('fs');
const SCHEMA = require('./schema');

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  null;

const explicitDriver = (process.env.DB_DRIVER || '').toLowerCase();
const driver = explicitDriver || (connectionString ? 'postgres' : 'sqlite');

let db;
if (driver === 'postgres' || driver === 'postgresql') {
  const PostgresAdapter = require('./postgres-adapter');
  db = new PostgresAdapter(connectionString);
  console.log('[db] driver = postgres');
} else {
  const SQLiteAdapter = require('./sqlite-adapter');
  const dataDir = path.join(__dirname, '..', '..', 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = process.env.SQLITE_PATH || path.join(dataDir, 'twizon.db');
  db = new SQLiteAdapter(dbPath);
  console.log('[db] driver = sqlite ->', dbPath);
}

// db.ready resolves once the schema has been applied (CREATE TABLE IF NOT
// EXISTS — safe to run on every boot / every cold start). Both server.js and
// api/index.js await this before handling requests.
db.ready = db.exec(SCHEMA).catch((err) => {
  console.error('[db] schema initialization failed:', err.message);
  throw err;
});

module.exports = db;

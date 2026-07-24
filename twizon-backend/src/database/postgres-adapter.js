// postgres-adapter.js — implements the same adapter interface (see
// adapter-interface.js) on top of PostgreSQL via the "pg" package.
//
// This is the drop-in replacement path: attach a Postgres database (e.g.
// Vercel Postgres / Neon) and set DATABASE_URL (or let Vercel's integration
// inject POSTGRES_URL) — every route in src/routes/*.js keeps working
// unchanged, because they only ever call db.get/db.all/db.run/db.exec/
// db.transaction, never a driver-specific API.
//
// "pg" is listed in package.json's dependencies, so Vercel's build step (and
// any `npm install` run somewhere with normal registry access) installs it
// automatically. It's require()'d lazily here purely so this file doesn't
// throw at import time in environments where it's genuinely absent (like
// this development sandbox, which has no npm registry access at all) — in
// that case you get a clear error message instead of a crash.
'use strict';

function translatePlaceholders(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

class PostgresAdapter {
  constructor(connectionString) {
    let Pool;
    try {
      ({ Pool } = require('pg'));
    } catch (err) {
      throw new Error(
        'DB_DRIVER=postgres was requested but the "pg" package is not installed. ' +
        'Run `npm install pg` (requires npm registry access) and restart the server.'
      );
    }
    if (!connectionString) {
      throw new Error('DB_DRIVER=postgres requires a DATABASE_URL (or POSTGRES_URL) environment variable.');
    }
    // Hosted Postgres (Vercel Postgres/Neon, Supabase, Railway, etc.) almost
    // always requires TLS. Skip it only for an explicit local connection, or
    // if the caller opts out via PGSSL=disable.
    const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
    const sslDisabled = process.env.PGSSL === 'disable';
    this.pool = new Pool({
      connectionString,
      ssl: (isLocal || sslDisabled) ? false : { rejectUnauthorized: false }
    });
  }

  async get(sql, params = []) {
    const res = await this.pool.query(translatePlaceholders(sql), params);
    return res.rows[0];
  }

  async all(sql, params = []) {
    const res = await this.pool.query(translatePlaceholders(sql), params);
    return res.rows;
  }

  async run(sql, params = []) {
    const res = await this.pool.query(translatePlaceholders(sql), params);
    return { changes: res.rowCount, lastInsertRowid: undefined };
  }

  async exec(sql) {
    await this.pool.query(sql);
  }

  async transaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn();
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.pool.end();
  }
}

module.exports = PostgresAdapter;

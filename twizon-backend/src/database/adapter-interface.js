// adapter-interface.js — documents the contract every database adapter must
// implement. Route code (src/routes/*.js) only ever calls these methods —
// never a driver-specific API — so swapping SQLite for PostgreSQL later means
// writing one new adapter file, not touching the application layer.
//
// All SQL passed to these methods uses "?" positional placeholders regardless
// of driver (adapters translate internally, e.g. to "$1,$2,..." for Postgres).
// Every method is async, since a real network database (Postgres) is
// inherently asynchronous — the SQLite adapter simply resolves immediately.
//
//   get(sql, params)   -> Promise<object|undefined>   one row
//   all(sql, params)   -> Promise<object[]>            zero or more rows
//   run(sql, params)   -> Promise<{changes, lastInsertRowid}>  for INSERT/UPDATE/DELETE
//   exec(sql)          -> Promise<void>                raw/multi-statement SQL (schema, migrations)
//   transaction(fn)    -> Promise<any>                 best-effort BEGIN/COMMIT/ROLLBACK wrapper
//                         (NOTE: fn's own db.get/all/run calls still go through
//                         the shared pool/connection, not a dedicated tx client —
//                         fine for today's single-statement routes; a stricter
//                         per-transaction client handle is a future improvement
//                         if/when multi-statement transactions are needed)
'use strict';
module.exports = {}; // documentation-only module, nothing to export

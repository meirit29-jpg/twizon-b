// sqlite-adapter.js — implements the adapter interface (see adapter-interface.js)
// on top of Node's built-in node:sqlite module. Default driver; zero external deps.
'use strict';
const { DatabaseSync } = require('node:sqlite');

class SQLiteAdapter {
  constructor(filePath) {
    this.raw = new DatabaseSync(filePath);
    this.raw.exec('PRAGMA journal_mode = WAL;');
    this.raw.exec('PRAGMA foreign_keys = ON;');
    this._stmtCache = new Map();
  }

  _stmt(sql) {
    let s = this._stmtCache.get(sql);
    if (!s) { s = this.raw.prepare(sql); this._stmtCache.set(sql, s); }
    return s;
  }

  async get(sql, params = []) {
    return this._stmt(sql).get(...params);
  }

  async all(sql, params = []) {
    return this._stmt(sql).all(...params);
  }

  async run(sql, params = []) {
    const info = this._stmt(sql).run(...params);
    return { changes: info.changes, lastInsertRowid: info.lastInsertRowid };
  }

  async exec(sql) {
    this.raw.exec(sql);
  }

  async transaction(fn) {
    this.raw.exec('BEGIN');
    try {
      const result = await fn();
      this.raw.exec('COMMIT');
      return result;
    } catch (err) {
      this.raw.exec('ROLLBACK');
      throw err;
    }
  }

  async close() {
    this.raw.close();
  }
}

module.exports = SQLiteAdapter;

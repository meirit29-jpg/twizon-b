// router.js — tiny Express-like router built on node:http, since npm registry
// access isn't available in this sandbox. Supports app.get/post/put/delete with
// ":param" path segments, JSON body parsing, JSON responses, and CORS.
'use strict';
const { URL } = require('url');

function pathToRegex(path) {
  const paramNames = [];
  const pattern = path
    .replace(/\/:[a-zA-Z_]+/g, (m) => {
      paramNames.push(m.slice(2));
      return '/([^/]+)';
    });
  return { regex: new RegExp(`^${pattern}$`), paramNames };
}

class Router {
  constructor() {
    this.routes = []; // {method, regex, paramNames, handler}
  }

  _add(method, path, handler) {
    const { regex, paramNames } = pathToRegex(path);
    this.routes.push({ method, regex, paramNames, handler });
  }

  get(path, handler) { this._add('GET', path, handler); }
  post(path, handler) { this._add('POST', path, handler); }
  put(path, handler) { this._add('PUT', path, handler); }
  patch(path, handler) { this._add('PATCH', path, handler); }
  delete(path, handler) { this._add('DELETE', path, handler); }

  async handle(req, res) {
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(u.pathname);

    // CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const match = this.routes.find(r => r.method === req.method && r.regex.test(pathname));
    if (!match) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'not_found', path: pathname }));
    }
    const m = pathname.match(match.regex);
    const params = {};
    match.paramNames.forEach((name, i) => { params[name] = m[i + 1]; });
    const query = Object.fromEntries(u.searchParams.entries());

    let body = {};
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      body = await parseBody(req);
    }

    const ctx = { req, res, params, query, body };
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data, null, 2));
    };
    ctx.json = json;

    try {
      await match.handler(ctx);
    } catch (err) {
      console.error(err);
      json(500, { error: 'server_error', message: err.message });
    }
  }
}

function parseBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      const ct = req.headers['content-type'] || '';
      if (ct.includes('application/json')) {
        try { resolve(JSON.parse(raw)); } catch { resolve({}); }
      } else {
        resolve({ _raw: raw });
      }
    });
    req.on('error', () => resolve({}));
  });
}

module.exports = Router;

// auth.js — real password hashing using Node's built-in crypto.scrypt (no external deps).
// NOTE: this module provides real hashed-password storage + verification for the
// staff_users table (so the schema/DB layer is genuinely production-shaped), but
// session/token management (JWT, refresh tokens, rate limiting, etc.) was explicitly
// deferred to the next phase by the user ("same as this + full real auth").
'use strict';
const crypto = require('crypto');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const [, salt, hash] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(derived, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function genCode(prefix) {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${n}`;
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

module.exports = { hashPassword, verifyPassword, genCode, genId };

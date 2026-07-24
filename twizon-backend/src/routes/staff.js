'use strict';
const { genId, genCode, hashPassword, verifyPassword } = require('../auth');

module.exports = function registerStaffRoutes(router, db) {
  // Create a staff user (manager / technician / warehouse). In the real product
  // this happens automatically at provisioning time; exposed here directly so the
  // API is testable end-to-end.
  router.post('/api/organizations/:orgId/staff', async ({ params, body, json }) => {
    const org = await db.get('SELECT * FROM organizations WHERE id=?', [params.orgId]);
    if (!org) return json(404, { error: 'org_not_found' });
    const { name, email, password, role, specialty, level, locations, efficiency } = body;
    if (!name || !role) return json(400, { error: 'name and role are required' });
    if (!['manager', 'technician', 'warehouse'].includes(role)) {
      return json(400, { error: 'role must be manager, technician, or warehouse' });
    }
    const id = genId('stf');
    const accessCode = genCode(role === 'technician' ? 'TECH' : role === 'warehouse' ? 'WH' : 'MGR');
    const passwordHash = password ? hashPassword(password) : null;
    const createdAt = new Date().toISOString();
    await db.run(
      `INSERT INTO staff_users
       (id,org_id,name,email,password_hash,role,access_code,specialty,level,locations,efficiency,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, params.orgId, name, email || null, passwordHash, role, accessCode,
       specialty || null, level || null, JSON.stringify(locations || []), efficiency ?? 1.0, createdAt]
    );
    const user = await db.get(
      'SELECT id,org_id,name,email,role,access_code,specialty,level,locations,efficiency,created_at FROM staff_users WHERE id=?',
      [id]
    );
    json(201, user);
  });

  router.get('/api/organizations/:orgId/staff', async ({ params, query, json }) => {
    let sql = 'SELECT id,org_id,name,email,role,access_code,specialty,level,locations,efficiency,created_at FROM staff_users WHERE org_id=?';
    const args = [params.orgId];
    if (query.role) { sql += ' AND role=?'; args.push(query.role); }
    json(200, await db.all(sql, args));
  });

  // Basic credential check against the hashed password. This proves the schema
  // and hashing are real and working; full session/token/auth-middleware
  // infrastructure is the deferred "real auth" phase.
  router.post('/api/auth/staff-login', async ({ body, json }) => {
    const { email, password } = body;
    if (!email || !password) return json(400, { error: 'email and password are required' });
    const user = await db.get('SELECT * FROM staff_users WHERE email=?', [email]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return json(401, { error: 'invalid_credentials' });
    }
    const { password_hash, ...safe } = user;
    json(200, { ...safe, note: 'Basic credential check only — session/token issuance is part of the deferred full-auth phase.' });
  });
};

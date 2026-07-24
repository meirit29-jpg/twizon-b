'use strict';
const { genId, genCode } = require('../auth');

module.exports = function registerOrganizationRoutes(router, db) {
  // Signup: creates an org and auto-provisions manager + warehouse access codes
  // (mirrors the demo's "provisionAccess()" — the moment a company buys the
  // product, staff codes are generated; customer access is provisioned free
  // of charge separately via POST /api/organizations/:orgId/customers).
  router.post('/api/organizations', async ({ body, json }) => {
    const { name, seats = 1, pricePerSeat = 149 } = body;
    if (!name) return json(400, { error: 'name is required' });
    const id = genId('org');
    const managerCode = genCode('MGR');
    const warehouseCode = genCode('WH');
    const createdAt = new Date().toISOString();
    await db.run(
      `INSERT INTO organizations (id,name,seats,price_per_seat,manager_code,warehouse_code,created_at)
       VALUES (?,?,?,?,?,?,?)`,
      [id, name, seats, pricePerSeat, managerCode, warehouseCode, createdAt]
    );
    const org = await db.get('SELECT * FROM organizations WHERE id=?', [id]);
    json(201, org);
  });

  router.get('/api/organizations/:id', async ({ params, json }) => {
    const org = await db.get('SELECT * FROM organizations WHERE id=?', [params.id]);
    if (!org) return json(404, { error: 'not_found' });
    json(200, org);
  });

  router.get('/api/organizations', async ({ json }) => {
    json(200, await db.all('SELECT * FROM organizations ORDER BY created_at DESC', []));
  });
};

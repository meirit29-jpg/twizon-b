'use strict';
const { genId } = require('../auth');

module.exports = function registerEquipmentRoutes(router, db) {
  router.post('/api/organizations/:orgId/equipment', async ({ params, body, json }) => {
    const { customerId, name, category, plate, serial, hours, location } = body;
    if (!customerId || !name) return json(400, { error: 'customerId and name are required' });
    const customer = await db.get('SELECT * FROM customers WHERE id=? AND org_id=?', [customerId, params.orgId]);
    if (!customer) return json(404, { error: 'customer_not_found' });
    const id = genId('eq');
    const createdAt = new Date().toISOString();
    await db.run(
      `INSERT INTO equipment (id,org_id,customer_id,name,category,plate,serial,hours,location,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [id, params.orgId, customerId, name, category || null, plate || null, serial || null, hours || 0, location || null, createdAt]
    );
    json(201, await db.get('SELECT * FROM equipment WHERE id=?', [id]));
  });

  // Lists equipment scoped by org, optionally further scoped to one customer
  // (this is the per-customer ownership rule: a customer must only ever see
  // ?customerId=<their own id>).
  router.get('/api/organizations/:orgId/equipment', async ({ params, query, json }) => {
    let sql = 'SELECT * FROM equipment WHERE org_id=?';
    const args = [params.orgId];
    if (query.customerId) { sql += ' AND customer_id=?'; args.push(query.customerId); }
    json(200, await db.all(sql + ' ORDER BY created_at DESC', args));
  });

  router.get('/api/equipment/:id', async ({ params, json }) => {
    const eq = await db.get('SELECT * FROM equipment WHERE id=?', [params.id]);
    if (!eq) return json(404, { error: 'not_found' });
    json(200, eq);
  });

  // Updates the engine-hours meter reading directly (used e.g. by an admin
  // correction; normal hours updates happen automatically when a call closes —
  // see PATCH /api/calls/:id/close).
  router.patch('/api/equipment/:id/hours', async ({ params, body, json }) => {
    const eq = await db.get('SELECT * FROM equipment WHERE id=?', [params.id]);
    if (!eq) return json(404, { error: 'not_found' });
    const { hours } = body;
    if (typeof hours !== 'number' || hours < eq.hours) {
      return json(400, { error: 'hours must be a number >= current reading', current: eq.hours });
    }
    await db.run('UPDATE equipment SET hours=? WHERE id=?', [hours, params.id]);
    json(200, await db.get('SELECT * FROM equipment WHERE id=?', [params.id]));
  });
};

'use strict';
const { genId } = require('../auth');

module.exports = function registerPartsRoutes(router, db) {
  router.post('/api/organizations/:orgId/parts-catalog', async ({ params, body, json }) => {
    const { name, sku, stock } = body;
    if (!name) return json(400, { error: 'name is required' });
    const id = genId('part');
    await db.run('INSERT INTO parts_catalog (id,org_id,name,sku,stock) VALUES (?,?,?,?,?)',
      [id, params.orgId, name, sku || null, stock || 0]);
    json(201, await db.get('SELECT * FROM parts_catalog WHERE id=?', [id]));
  });

  router.get('/api/organizations/:orgId/parts-catalog', async ({ params, json }) => {
    json(200, await db.all('SELECT * FROM parts_catalog WHERE org_id=?', [params.orgId]));
  });

  router.post('/api/calls/:callId/parts-orders', async ({ params, body, json }) => {
    const call = await db.get('SELECT * FROM calls WHERE id=?', [params.callId]);
    if (!call) return json(404, { error: 'call_not_found' });
    const { partId, qty } = body;
    const part = await db.get('SELECT * FROM parts_catalog WHERE id=?', [partId]);
    if (!part) return json(404, { error: 'part_not_found' });
    const id = genId('po');
    const createdAt = new Date().toISOString();
    await db.run('INSERT INTO parts_orders (id,call_id,part_id,qty,status,created_at) VALUES (?,?,?,?,?,?)',
      [id, params.callId, partId, qty || 1, 'pending', createdAt]);
    await db.run("UPDATE calls SET status='waiting_part' WHERE id=?", [params.callId]);
    json(201, await db.get('SELECT * FROM parts_orders WHERE id=?', [id]));
  });

  router.get('/api/calls/:callId/parts-orders', async ({ params, json }) => {
    json(200, await db.all('SELECT * FROM parts_orders WHERE call_id=?', [params.callId]));
  });

  router.patch('/api/parts-orders/:id', async ({ params, body, json }) => {
    const order = await db.get('SELECT * FROM parts_orders WHERE id=?', [params.id]);
    if (!order) return json(404, { error: 'not_found' });
    const { status } = body;
    if (!['pending', 'ready', 'fulfilled'].includes(status)) return json(400, { error: 'invalid status' });
    await db.run('UPDATE parts_orders SET status=? WHERE id=?', [status, params.id]);
    json(200, await db.get('SELECT * FROM parts_orders WHERE id=?', [params.id]));
  });
};

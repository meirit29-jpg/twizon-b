'use strict';
const { genId, genCode } = require('../auth');

module.exports = function registerCustomerRoutes(router, db) {
  // Provision a customer: generates the free access code the customer uses to
  // log in and see only their own equipment (per the "access is free of charge,
  // part of the service" requirement).
  router.post('/api/organizations/:orgId/customers', async ({ params, body, json }) => {
    const org = await db.get('SELECT * FROM organizations WHERE id=?', [params.orgId]);
    if (!org) return json(404, { error: 'org_not_found' });
    const { name } = body;
    if (!name) return json(400, { error: 'name is required' });
    const id = genId('cust');
    const accessCode = genCode('CUST');
    const createdAt = new Date().toISOString();
    await db.run(
      'INSERT INTO customers (id,org_id,name,access_code,created_at) VALUES (?,?,?,?,?)',
      [id, params.orgId, name, accessCode, createdAt]
    );
    json(201, await db.get('SELECT * FROM customers WHERE id=?', [id]));
  });

  router.get('/api/organizations/:orgId/customers', async ({ params, json }) => {
    json(200, await db.all('SELECT * FROM customers WHERE org_id=? ORDER BY created_at', [params.orgId]));
  });

  // Customer login: identifier = customer name + access code (as specified:
  // "הלקוח יכול להתחבר על ידי קוד מזהה ושם לקוח").
  router.post('/api/auth/customer-login', async ({ body, json }) => {
    const { name, code } = body;
    if (!name || !code) return json(400, { error: 'name and code are required' });
    const customer = await db.get('SELECT * FROM customers WHERE name=? AND access_code=?', [name, code]);
    if (!customer) return json(401, { error: 'invalid_name_or_code' });
    json(200, customer);
  });
};

'use strict';
const { genId } = require('../auth');

module.exports = function registerReportRoutes(router, db) {
  router.post('/api/calls/:callId/report', async ({ params, body, json }) => {
    const call = await db.get('SELECT * FROM calls WHERE id=?', [params.callId]);
    if (!call) return json(404, { error: 'call_not_found' });
    const { content } = body;
    const id = genId('rpt');
    const createdAt = new Date().toISOString();
    await db.run('INSERT INTO reports (id,call_id,content,created_at) VALUES (?,?,?,?)',
      [id, params.callId, content || '', createdAt]);
    json(201, await db.get('SELECT * FROM reports WHERE id=?', [id]));
  });

  router.get('/api/calls/:callId/report', async ({ params, json }) => {
    const report = await db.get('SELECT * FROM reports WHERE call_id=? ORDER BY created_at DESC LIMIT 1', [params.callId]);
    if (!report) return json(404, { error: 'not_found' });
    json(200, report);
  });
};

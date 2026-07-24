'use strict';
const { genId } = require('../auth');

module.exports = function registerAttendanceRoutes(router, db) {
  router.post('/api/staff/:staffId/clock-in', async ({ params, json }) => {
    const staff = await db.get('SELECT * FROM staff_users WHERE id=?', [params.staffId]);
    if (!staff) return json(404, { error: 'staff_not_found' });
    const open = await db.get('SELECT * FROM attendance WHERE staff_id=? AND clock_out IS NULL', [params.staffId]);
    if (open) return json(409, { error: 'already_clocked_in', record: open });
    const id = genId('att');
    await db.run('INSERT INTO attendance (id,staff_id,clock_in,clock_out) VALUES (?,?,?,NULL)',
      [id, params.staffId, new Date().toISOString()]);
    json(201, await db.get('SELECT * FROM attendance WHERE id=?', [id]));
  });

  router.post('/api/staff/:staffId/clock-out', async ({ params, json }) => {
    const open = await db.get('SELECT * FROM attendance WHERE staff_id=? AND clock_out IS NULL', [params.staffId]);
    if (!open) return json(404, { error: 'not_clocked_in' });
    await db.run('UPDATE attendance SET clock_out=? WHERE id=?', [new Date().toISOString(), open.id]);
    json(200, await db.get('SELECT * FROM attendance WHERE id=?', [open.id]));
  });

  router.get('/api/staff/:staffId/attendance', async ({ params, json }) => {
    json(200, await db.all('SELECT * FROM attendance WHERE staff_id=? ORDER BY clock_in DESC', [params.staffId]));
  });

  // Nearby technicians: same-location match first, then ascending active-call load.
  router.get('/api/organizations/:orgId/technicians/:techId/nearby', async ({ params, json }) => {
    const tech = await db.get("SELECT * FROM staff_users WHERE id=? AND role='technician'", [params.techId]);
    if (!tech) return json(404, { error: 'technician_not_found' });
    const myLoc = JSON.parse(tech.locations || '[]')[0] || null;
    const others = await db.all(
      "SELECT * FROM staff_users WHERE org_id=? AND role='technician' AND id!=?",
      [params.orgId, params.techId]
    );
    const withLoad = [];
    for (const t of others) {
      const row = await db.get("SELECT COUNT(*) as c FROM calls WHERE assigned_tech_id=? AND status!='done'", [t.id]);
      const loc = JSON.parse(t.locations || '[]')[0] || null;
      withLoad.push({ id: t.id, name: t.name, location: loc, activeLoad: row.c, sameLocation: loc === myLoc });
    }
    withLoad.sort((a, b) => (b.sameLocation - a.sameLocation) || (a.activeLoad - b.activeLoad));
    json(200, withLoad);
  });
};

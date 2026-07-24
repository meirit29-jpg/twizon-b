'use strict';
const { genId } = require('../auth');

// Lightweight stand-in for the demo's buildAIBrief() — real NLP/AI scoring can
// replace this later without changing the API shape.
function buildAiBrief(category, description) {
  const urgentWords = ['לא זז', 'תקוע', 'עשן', 'אש', 'לא עובד', 'תאונה'];
  const isUrgent = urgentWords.some(w => (description || '').includes(w));
  return {
    summary: `תקלה מסוג ${category || 'כללי'}: ${(description || '').slice(0, 140)}`,
    suggestedPriority: isUrgent ? 'urgent' : 'normal',
    generatedAt: new Date().toISOString()
  };
}

// Attachment storage: stored directly in the database as a base64 data URL,
// rather than written to local disk. This is deliberate — Vercel's (and most
// serverless platforms') filesystem is read-only outside /tmp and does not
// persist between invocations or across the multiple parallel instances that
// serve traffic, so a disk-based /uploads folder cannot work there. Storing
// the data URL as a TEXT column works fine for photos and short clips at
// beta scale; for large videos in real production, swap this for an object
// store (Vercel Blob / S3 / Cloudinary) and keep only the resulting URL here
// — no other code changes needed since callers only ever see `attachment_data`
// as "whatever URL/data the browser can render in an <img>/<video> tag".
function parseAttachment(dataUrl) {
  const match = /^data:(.+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  const mime = match[1];
  return { data: dataUrl, type: mime.startsWith('image') ? 'image' : 'video' };
}

module.exports = function registerCallRoutes(router, db) {
  // Open a new service call. Optionally includes a photo/video attachment as a
  // base64 data URL (attachmentData) — stored on the call row, visible to
  // technician + manager same as the demo.
  router.post('/api/organizations/:orgId/calls', async ({ params, body, json }) => {
    const { equipmentId, customerId, category, description, priority, attachmentData } = body;
    if (!equipmentId || !customerId) return json(400, { error: 'equipmentId and customerId are required' });
    const equipment = await db.get('SELECT * FROM equipment WHERE id=? AND org_id=?', [equipmentId, params.orgId]);
    if (!equipment) return json(404, { error: 'equipment_not_found' });

    const attachment = attachmentData ? parseAttachment(attachmentData) : null;

    const brief = buildAiBrief(category, description);
    const id = genId('call');
    const createdAt = new Date().toISOString();
    await db.run(
      `INSERT INTO calls
       (id,org_id,equipment_id,customer_id,status,priority,category,description,ai_brief,attachment_data,attachment_type,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, params.orgId, equipmentId, customerId, 'open', priority || brief.suggestedPriority,
       category || null, description || null, JSON.stringify(brief),
       attachment ? attachment.data : null, attachment ? attachment.type : null, createdAt]
    );
    json(201, await db.get('SELECT * FROM calls WHERE id=?', [id]));
  });

  router.get('/api/organizations/:orgId/calls', async ({ params, query, json }) => {
    let sql = 'SELECT * FROM calls WHERE org_id=?';
    const args = [params.orgId];
    if (query.customerId) { sql += ' AND customer_id=?'; args.push(query.customerId); }
    if (query.status) { sql += ' AND status=?'; args.push(query.status); }
    if (query.assignedTechId) { sql += ' AND assigned_tech_id=?'; args.push(query.assignedTechId); }
    json(200, await db.all(sql + ' ORDER BY created_at DESC', args));
  });

  router.get('/api/calls/:id', async ({ params, json }) => {
    const call = await db.get('SELECT * FROM calls WHERE id=?', [params.id]);
    if (!call) return json(404, { error: 'not_found' });
    json(200, call);
  });

  router.patch('/api/calls/:id/assign', async ({ params, body, json }) => {
    const call = await db.get('SELECT * FROM calls WHERE id=?', [params.id]);
    if (!call) return json(404, { error: 'not_found' });
    const { techId } = body;
    const tech = await db.get("SELECT * FROM staff_users WHERE id=? AND role='technician'", [techId]);
    if (!tech) return json(404, { error: 'technician_not_found' });
    await db.run("UPDATE calls SET assigned_tech_id=?, status='assigned' WHERE id=?", [techId, params.id]);
    json(200, await db.get('SELECT * FROM calls WHERE id=?', [params.id]));
  });

  router.patch('/api/calls/:id/status', async ({ params, body, json }) => {
    const call = await db.get('SELECT * FROM calls WHERE id=?', [params.id]);
    if (!call) return json(404, { error: 'not_found' });
    const { status } = body;
    if (!['open', 'assigned', 'in_progress', 'waiting_part', 'done'].includes(status)) {
      return json(400, { error: 'invalid status' });
    }
    await db.run('UPDATE calls SET status=? WHERE id=?', [status, params.id]);
    json(200, await db.get('SELECT * FROM calls WHERE id=?', [params.id]));
  });

  // Close a call: requires an updated engine-hours reading (must be >= the
  // equipment's current reading, same monotonic rule as the demo), cascades
  // into equipment.hours so downstream health-score calculations stay correct.
  router.patch('/api/calls/:id/close', async ({ params, body, json }) => {
    const call = await db.get('SELECT * FROM calls WHERE id=?', [params.id]);
    if (!call) return json(404, { error: 'not_found' });
    const equipment = await db.get('SELECT * FROM equipment WHERE id=?', [call.equipment_id]);
    const { hoursAtClose, completionNotes, signatureData } = body;
    if (typeof hoursAtClose !== 'number' || hoursAtClose < equipment.hours) {
      return json(400, { error: 'hoursAtClose must be a number >= current equipment hours', current: equipment.hours });
    }
    const closedAt = new Date().toISOString();
    await db.run(
      `UPDATE calls SET status='done', hours_at_close=?, completion_notes=?, signature_data=?, closed_at=? WHERE id=?`,
      [hoursAtClose, completionNotes || null, signatureData || null, closedAt, params.id]
    );
    await db.run('UPDATE equipment SET hours=? WHERE id=?', [hoursAtClose, call.equipment_id]);
    json(200, await db.get('SELECT * FROM calls WHERE id=?', [params.id]));
  });

  // Health score / predictive alert — same formula shape as the demo, computed
  // live from real DB rows instead of an in-memory array.
  router.get('/api/equipment/:id/health', async ({ params, json }) => {
    const equipment = await db.get('SELECT * FROM equipment WHERE id=?', [params.id]);
    if (!equipment) return json(404, { error: 'not_found' });
    const calls = await db.all('SELECT * FROM calls WHERE equipment_id=?', [params.id]);
    const urgentCount = calls.filter(c => c.priority === 'urgent').length;
    const openCount = calls.filter(c => c.status !== 'done').length;
    let score = 100 - calls.length * 2 - urgentCount * 5 - openCount * 3 - Math.floor(equipment.hours / 1000);
    score = Math.max(0, Math.min(100, score));
    const label = score >= 80 ? 'good' : score >= 60 ? 'warning' : 'critical';
    const hoursSinceInterval = equipment.hours % 500;
    const remainingToService = 500 - hoursSinceInterval;
    const alert = score < 60 ? 'critical' : remainingToService <= 60 ? 'warning' : null;
    json(200, { equipmentId: params.id, score, label, callCount: calls.length, remainingToService, alert });
  });
};

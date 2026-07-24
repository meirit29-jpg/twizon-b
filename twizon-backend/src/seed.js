// seed.js — populates the real database with data equivalent to the HTML demo's
// in-memory arrays, so the new backend is testable end-to-end with realistic data.
// Works against whichever adapter is active (DB_DRIVER=sqlite|postgres).
'use strict';
const db = require('./database');
const { genId, genCode, hashPassword } = require('./auth');

async function seed() {
  await db.ready;
  const now = new Date().toISOString();

  const orgId = genId('org');
  await db.run(
    `INSERT INTO organizations (id,name,seats,price_per_seat,manager_code,warehouse_code,created_at)
     VALUES (?,?,?,?,?,?,?)`,
    [orgId, 'טכני-סרוויס מלגזות בע"מ', 6, 149, genCode('MGR'), genCode('WH'), now]
  );

  const manager = { id: genId('stf'), name: 'דני כהן', email: 'manager@twizon.demo' };
  await db.run(
    `INSERT INTO staff_users (id,org_id,name,email,password_hash,role,access_code,locations,created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [manager.id, orgId, manager.name, manager.email, hashPassword('demo1234'), 'manager', genCode('MGR'), '[]', now]
  );

  const techDefs = [
    { name: 'אבי לוי', specialty: 'הידראוליקה', level: 'בכיר', locations: ['תל אביב', 'רמת גן'] },
    { name: 'משה פרץ', specialty: 'חשמל', level: 'רגיל', locations: ['חיפה'] },
    { name: 'יוסי אזולאי', specialty: 'מכני', level: 'רגיל', locations: ['תל אביב'] },
    { name: 'רועי ביטון', specialty: 'צמיגים', level: 'זוטר', locations: ['באר שבע'] }
  ];
  const techs = [];
  for (let i = 0; i < techDefs.length; i++) {
    const t = techDefs[i];
    const id = genId('stf');
    await db.run(
      `INSERT INTO staff_users (id,org_id,name,email,password_hash,role,access_code,specialty,level,locations,efficiency,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, orgId, t.name, `tech${i + 1}@twizon.demo`, hashPassword('demo1234'), 'technician',
       genCode('TECH'), t.specialty, t.level, JSON.stringify(t.locations), 1 + Math.random() * 0.4, now]
    );
    techs.push({ id, ...t });
  }

  const whStaff = { id: genId('stf'), name: 'שרה מזרחי' };
  await db.run(
    `INSERT INTO staff_users (id,org_id,name,email,password_hash,role,access_code,locations,created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [whStaff.id, orgId, whStaff.name, 'wh1@twizon.demo', hashPassword('demo1234'), 'warehouse', genCode('WH'), '[]', now]
  );

  const customerNames = ['שטראוס בע"מ', 'אלקטרה בע"מ', 'שופרסל בע"מ', 'תנובה בע"מ'];
  const customers = [];
  for (const name of customerNames) {
    const id = genId('cust');
    const code = genCode('CUST');
    await db.run(`INSERT INTO customers (id,org_id,name,access_code,created_at) VALUES (?,?,?,?,?)`,
      [id, orgId, name, code, now]);
    customers.push({ id, name, code });
  }

  const equipmentDefs = [
    { customer: 0, name: 'מלגזה טויוטה 8FG', category: 'מכני', plate: '12-345-67', hours: 3200, location: 'תל אביב' },
    { customer: 0, name: 'מלגזה קומאטסו FG25', category: 'הידראוליקה', plate: '23-456-78', hours: 1800, location: 'תל אביב' },
    { customer: 1, name: 'מלגזה היונדאי 25D-9', category: 'חשמל', plate: '34-567-89', hours: 4100, location: 'חיפה' },
    { customer: 2, name: 'מלגזה קלארק C25', category: 'מכני', plate: '45-678-90', hours: 900, location: 'ראשון לציון' },
    { customer: 3, name: 'מלגזה יונדאי 20BH-9', category: 'צמיגים', plate: '56-789-01', hours: 2600, location: 'באר שבע' }
  ];
  const equipmentSeed = [];
  for (const e of equipmentDefs) {
    const id = genId('eq');
    await db.run(
      `INSERT INTO equipment (id,org_id,customer_id,name,category,plate,serial,hours,location,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [id, orgId, customers[e.customer].id, e.name, e.category, e.plate, null, e.hours, e.location, now]
    );
    equipmentSeed.push({ id, ...e });
  }

  const callsSeed = [
    { eq: 0, cust: 0, status: 'open', priority: 'urgent', category: 'הידראוליקה', description: 'המלגזה לא מרימה משקל, יש דליפת שמן' },
    { eq: 1, cust: 0, status: 'assigned', priority: 'normal', category: 'מכני', description: 'רעש חריג בהילוכים' },
    { eq: 2, cust: 1, status: 'in_progress', priority: 'normal', category: 'חשמל', description: 'תקלה בלוח בקרה' },
    { eq: 3, cust: 2, status: 'done', priority: 'normal', category: 'צמיגים', description: 'החלפת צמיג קדמי' }
  ];
  for (let i = 0; i < callsSeed.length; i++) {
    const c = callsSeed[i];
    const id = genId('call');
    const eq = equipmentSeed[c.eq];
    const brief = JSON.stringify({ summary: `תקלה מסוג ${c.category}: ${c.description}`, suggestedPriority: c.priority, generatedAt: now });
    const assignedTech = c.status !== 'open' ? techs[i % techs.length].id : null;
    await db.run(
      `INSERT INTO calls (id,org_id,equipment_id,customer_id,status,priority,category,description,ai_brief,assigned_tech_id,created_at,closed_at,hours_at_close,completion_notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, orgId, eq.id, customers[c.cust].id, c.status, c.priority, c.category, c.description, brief,
       assignedTech, now, c.status === 'done' ? now : null, c.status === 'done' ? eq.hours + 5 : null,
       c.status === 'done' ? 'הוחלף צמיג קדמי, נבדק לחץ אוויר בכל הצמיגים' : null]
    );
  }

  console.log('Seed complete.');
  console.log('Organization ID:', orgId);
  console.log('Manager login:  email=manager@twizon.demo  password=demo1234');
  console.log('Technician logins: tech1@twizon.demo .. tech4@twizon.demo  password=demo1234');
  console.log('Customers (name + access code):');
  customers.forEach(c => console.log(`  ${c.name}  ->  ${c.code}`));
  return orgId;
}

if (require.main === module) {
  seed().catch(err => { console.error(err); process.exit(1); });
}
module.exports = seed;

// schema.js — table definitions written in dialect-portable SQL (TEXT/REAL/INTEGER
// types, app-generated string primary keys instead of AUTOINCREMENT, standard
// CHECK/REFERENCES/CREATE INDEX IF NOT EXISTS syntax). Runs unchanged against
// both the SQLite adapter and the Postgres adapter.
'use strict';

module.exports = `
CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  seats INTEGER NOT NULL DEFAULT 1,
  price_per_seat REAL NOT NULL DEFAULT 149,
  manager_code TEXT UNIQUE,
  warehouse_code TEXT UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL CHECK(role IN ('manager','technician','warehouse')),
  access_code TEXT,
  specialty TEXT,
  level TEXT,
  locations TEXT,
  efficiency REAL DEFAULT 1.0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  access_code TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  name TEXT NOT NULL,
  category TEXT,
  plate TEXT,
  serial TEXT,
  hours REAL DEFAULT 0,
  location TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT DEFAULT 'normal',
  category TEXT,
  description TEXT,
  ai_brief TEXT,
  assigned_tech_id TEXT REFERENCES staff_users(id),
  attachment_data TEXT,
  attachment_type TEXT,
  completion_notes TEXT,
  hours_at_close REAL,
  signature_data TEXT,
  created_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS parts_catalog (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  sku TEXT,
  stock INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS parts_orders (
  id TEXT PRIMARY KEY,
  call_id TEXT NOT NULL REFERENCES calls(id),
  part_id TEXT NOT NULL REFERENCES parts_catalog(id),
  qty INTEGER DEFAULT 1,
  status TEXT DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  call_id TEXT NOT NULL REFERENCES calls(id),
  content TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  clock_in TEXT,
  clock_out TEXT
);

CREATE INDEX IF NOT EXISTS idx_staff_org ON staff_users(org_id);
CREATE INDEX IF NOT EXISTS idx_customers_org ON customers(org_id);
CREATE INDEX IF NOT EXISTS idx_equipment_org ON equipment(org_id);
CREATE INDEX IF NOT EXISTS idx_equipment_customer ON equipment(customer_id);
CREATE INDEX IF NOT EXISTS idx_calls_org ON calls(org_id);
CREATE INDEX IF NOT EXISTS idx_calls_customer ON calls(customer_id);
CREATE INDEX IF NOT EXISTS idx_calls_equipment ON calls(equipment_id);
CREATE INDEX IF NOT EXISTS idx_parts_orders_call ON parts_orders(call_id);
CREATE INDEX IF NOT EXISTS idx_reports_call ON reports(call_id);
CREATE INDEX IF NOT EXISTS idx_attendance_staff ON attendance(staff_id);
`;

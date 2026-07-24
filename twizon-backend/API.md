# API Reference

Base URL: `http://localhost:3001` (or `PORT` env var). All bodies/responses are JSON.

## Health
- `GET /api/health`

## Organizations
- `POST /api/organizations` `{ name, seats?, pricePerSeat? }` → creates org, auto-generates `manager_code` + `warehouse_code`
- `GET /api/organizations` → list all
- `GET /api/organizations/:id`

## Staff (manager / technician / warehouse)
- `POST /api/organizations/:orgId/staff` `{ name, email?, password?, role, specialty?, level?, locations?, efficiency? }`
- `GET /api/organizations/:orgId/staff?role=technician`
- `POST /api/auth/staff-login` `{ email, password }` → basic hash check (no session/token yet)

## Customers
- `POST /api/organizations/:orgId/customers` `{ name }` → auto-generates free access code
- `GET /api/organizations/:orgId/customers`
- `POST /api/auth/customer-login` `{ name, code }`

## Equipment
- `POST /api/organizations/:orgId/equipment` `{ customerId, name, category?, plate?, serial?, hours?, location? }`
- `GET /api/organizations/:orgId/equipment?customerId=...` (customerId scopes to one customer's own equipment)
- `GET /api/equipment/:id`
- `PATCH /api/equipment/:id/hours` `{ hours }` (must be >= current reading)
- `GET /api/equipment/:id/health` → health score / label / predictive alert

## Calls
- `POST /api/organizations/:orgId/calls` `{ equipmentId, customerId, category?, description?, priority?, attachmentData? }`
  - `attachmentData` is a base64 data URL (`data:image/png;base64,...` or `data:video/mp4;base64,...`), stored directly on the call row and returned as `attachment_data` — render it straight into an `<img>`/`<video>` `src`, no separate file endpoint
- `GET /api/organizations/:orgId/calls?customerId=&status=&assignedTechId=`
- `GET /api/calls/:id`
- `PATCH /api/calls/:id/assign` `{ techId }`
- `PATCH /api/calls/:id/status` `{ status }` (open|assigned|in_progress|waiting_part|done)
- `PATCH /api/calls/:id/close` `{ hoursAtClose, completionNotes?, signatureData? }` — `hoursAtClose` must be >= equipment's current hours; updates equipment.hours too

## Parts
- `POST /api/organizations/:orgId/parts-catalog` `{ name, sku?, stock? }`
- `GET /api/organizations/:orgId/parts-catalog`
- `POST /api/calls/:callId/parts-orders` `{ partId, qty? }` → also sets call status to `waiting_part`
- `GET /api/calls/:callId/parts-orders`
- `PATCH /api/parts-orders/:id` `{ status }` (pending|ready|fulfilled)

## Reports
- `POST /api/calls/:callId/report` `{ content }`
- `GET /api/calls/:callId/report`

## Attendance
- `POST /api/staff/:staffId/clock-in`
- `POST /api/staff/:staffId/clock-out`
- `GET /api/staff/:staffId/attendance`

## Nearby technicians
- `GET /api/organizations/:orgId/technicians/:techId/nearby` → other technicians, same-location first, then by ascending active call load

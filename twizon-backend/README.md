# Twizon Backend — Version 0.1.0 (Beta)

A real backend + real database for Twizon, structured to run as Vercel
serverless functions with a hosted PostgreSQL database, while still running
locally with zero setup (Node's built-in SQLite) for development.

## If you're redeploying after a previous attempt

If you already pushed an earlier version of this project to your Git repo,
**delete the old files below before committing this version on top** — don't
just unzip over the old folder:

- an old single-file `src/db.js` (this version's database code lives in the
  `src/database/` folder instead — the rename is deliberate, see below)
- an old `src/server.js` that calls `app.listen()`/`server.listen()` directly
  as the Vercel entry point, if you had one before `api/index.js` existed

Also double-check your Vercel project's **Settings → General → Root
Directory**: it must point at the folder that directly contains this
project's `package.json`, `vercel.json`, and `api/` folder (e.g. if you
committed this as a subfolder named `twizon-backend` in a larger repo, Root
Directory must be set to `twizon-backend`, not left at the repo root) —
otherwise Vercel won't find `api/index.js` as the function to run.

### Why this matters technically

An earlier version of this backend used a flat `src/db.js` file. Node
resolves `require('./db')` to a same-named **file** before it ever looks for
a same-named **folder** — so if both `src/db.js` (old) and `src/db/` (new)
ended up committed side by side, the old file silently won every time,
which is exactly what caused the `Cannot read properties of undefined
(reading 'then')` crash on `db.ready.then(...)`: the old file never defined
`.ready` at all. This version renames the folder to `src/database/` so that
specific collision is now structurally impossible, regardless of what old
files might still be lying around in your repo.

## Why the code is split the way it is

Vercel doesn't run a persistent server — it invokes a stateless function per
request, and its filesystem is read-only outside `/tmp` and shared by nothing
between invocations. Two things follow from that, and both are already
handled here:

1. **No `.listen()` in the request path.** `src/app.js` builds the router
   with every route registered but never starts a server. `api/index.js`
   (Vercel's actual entry point) just exports `(req, res) => ...` and lets
   Vercel's runtime own the HTTP lifecycle. `src/server.js` (for running
   this on a persistent host, or locally) wraps the same router in a normal
   `http.createServer(...).listen(...)` — same route code, two different
   hosts.

2. **No local disk storage.** Photo/video attachments on a service call are
   stored as a base64 data URL directly in the `calls.attachment_data`
   column, not written to an `/uploads` folder — a serverless filesystem
   can't hold that reliably. Fine for photos and short clips at this stage;
   for large video at real scale, swap this for an object store (Vercel Blob
   / S3) later without touching any other code.

## Database driver: SQLite locally, PostgreSQL in production

The database layer is abstracted behind `src/database/adapter-interface.js` — every
route only calls `db.get/db.all/db.run/db.exec/db.transaction`, never a
driver-specific API. Which database is active is decided automatically:

- If `DATABASE_URL` (or Vercel's own `POSTGRES_URL` / `POSTGRES_PRISMA_URL` /
  `POSTGRES_URL_NON_POOLING`, auto-injected when you attach a Vercel Postgres
  or Neon integration) is set → **PostgreSQL**.
- Otherwise → **SQLite**, a local file at `data/twizon.db` (this only works
  for local development; it will not persist correctly on Vercel).
- `DB_DRIVER=sqlite` or `DB_DRIVER=postgres` overrides the auto-detection.

`pg` is listed in `package.json`'s dependencies, so Vercel's build step
installs it automatically — nothing to do there. (This development sandbox
has no npm registry access at all, which is also why it couldn't be tested
against a live Postgres instance here — see "What I could and couldn't
verify" below.)

## Deploying to Vercel

1. Push this folder to a Git repo and import it in Vercel (or run `vercel`
   from inside this folder with the Vercel CLI).
2. Add a Postgres database: in the Vercel dashboard, **Storage → Create
   Database → Postgres** (or connect Neon/Supabase/another provider) and
   attach it to this project. This auto-sets `POSTGRES_URL` and friends —
   no manual env var needed.
   - If you use a different Postgres provider instead, set `DATABASE_URL`
     yourself in Project Settings → Environment Variables.
3. Deploy. `vercel.json` routes every request to `api/index.js`, which loads
   `src/app.js`'s router and awaits `db.ready` (applies the schema — safe to
   run on every cold start) before handling the request.
4. Seed data: since the seed script (`src/seed.js`) is written for a local
   `node` process, run it once against the same database from your machine:
   ```bash
   DATABASE_URL="<value from Vercel's dashboard>" node src/seed.js
   ```
   (requires `npm install` locally first, since seeding needs `pg` — the one
   step this sandbox couldn't do itself).

## Running it locally (SQLite, zero install)

```bash
cd twizon-backend
node src/seed.js     # creates data/twizon.db and fills it with demo-equivalent data
node src/server.js   # starts the API on http://localhost:3001
```

Seeded demo credentials (also printed by the seed script):

- Manager: `manager@twizon.demo` / `demo1234`
- Technicians: `tech1@twizon.demo` .. `tech4@twizon.demo` / `demo1234`
- Customers: log in with company name + the printed `CUST-####` access code

## What I could and couldn't verify from this sandbox

This sandbox has no npm registry access, so I could not `npm install pg` or
connect to a live Postgres instance here. What I did verify:

- The SQLite path end-to-end (seed → server → every route), unchanged by
  this refactor.
- `api/index.js` invoked exactly the way Vercel calls it — a plain
  `(req, res)` function with no `.listen()` inside, wrapped in a throwaway
  test server here, confirmed `GET /` and the API routes both respond
  correctly instead of the 500 you hit before.
- The Postgres adapter's placeholder translation (`?` → `$1, $2, ...`) and
  its "clear error instead of a crash" behavior when `pg` isn't installed.
- Driver auto-detection: setting `DATABASE_URL` alone (no `DB_DRIVER`
  needed) correctly switches to the Postgres path.

What's still unverified until you deploy: the actual network round-trip to
your real hosted Postgres instance, and whether Vercel's specific Node
runtime version needs any further tweaking. If the deploy still errors after
this, send me the new error text/log and I'll keep iterating.

## What's implemented (this stage)

Full relational schema + working REST API for: organizations (with
auto-generated manager/warehouse access codes at "purchase" time), staff
users (manager/technician/warehouse, hashed passwords), customers (free
access-code login, scoped to their own equipment only), equipment (per-
customer ownership, engine-hours tracking), service calls (AI-brief stub,
photo/video attachment as an inline data URL, assignment, status
transitions, closing with monotonic engine-hours validation cascading into
equipment), parts catalog + orders, reports, attendance/clock-in-out, and
the nearby-technicians/request-help lookup.

See `API.md` for the full endpoint list with example requests.

## What's deliberately NOT in this stage

- **Full authentication** — real password hashing and a working login check
  exist, but no sessions/JWTs/refresh tokens/auth middleware yet.
- **Real payment processing** — no Stripe integration yet.
- **Mobile app** — not started.
- **Migrating the HTML demo's frontend to call this API** — the demo file
  still runs on its own in-memory data.

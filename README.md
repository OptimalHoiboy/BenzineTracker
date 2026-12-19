# ⛽ BenzineTracker

Fuel-cost splitting for shared cars. Track who drove what, keep a **liter saldo**
per car, split fairly — no prices, just kilometers and fuel.

## How it works

- Every **trip** (km + car, optional per-trip consumption override) consumes fuel:
  `km / 100 × consumption` (override, else the car's average).
- Every **filling** (liters) adds to the saldo of the car it was filled in.
- **Saldo is tracked per car**, not per person:
  `saldo(car) = Σ filled liters − Σ consumed liters`. The UI shows the total
  across cars with a per-car breakdown.
  Example: 100 km at 5.5 L/100 km → −5.5 L; tank 10 L → **+4.5 L**.
- **Reservations**: book a car up to 6 months ahead — whole day, or a time slot
  (`start_time`/`end_time`, single-day bookings only). No overlaps per car;
  two time-bound bookings may share a day when their times don't intersect.
- **QR links**: each person has a personal token → public page to log trips/fillings
  without an account. Admins generate, show and revoke tokens; generating a new
  token revokes the previous one (old QR links stop working immediately).
- **Admin**: grant/revoke admin, delete persons (cascades their data), audit log,
  CSV/JSON export. Trips *and fillings* are editable by their owner for **1 hour**
  after entry; after that only admins can.

## Stack

| Layer    | Tech                                          |
|----------|-----------------------------------------------|
| Frontend | React 18, Vite, TypeScript, Tailwind, shadcn/ui |
| Backend  | Express, better-sqlite3, TypeScript (Node ≥ 23.6 native TS) |
| Auth     | Authentik (OIDC) — or DEV_MODE cookie         |
| Tests    | vitest (frontend), node:test (backend)        |

## Project layout

```
├── src/                 frontend (React SPA — the repo root IS the frontend)
│   ├── api/             client.ts, types.ts, errors.ts
│   ├── components/
│   │   ├── app/         app components (TripForm, FillingForm, CarFilter, SaldoCard, …)
│   │   └── ui/          shadcn/ui primitives
│   ├── hooks/           use-me, use-data-refresh, use-pinned
│   ├── lib/             utils, saldo helpers (+ tests), clipboard
│   ├── views/           Dashboard, Calendar, Stats, People, Admin, QrPage, Login
│   └── test/            vitest setup
├── server/              backend (Express API)
│   └── src/
│       ├── index.ts     entry point
│       ├── app.ts       app factory (mounts auth + routes + static)
│       ├── config.ts    env config
│       ├── db/          client.ts, schema.sql
│       ├── lib/         saldo, audit, csv, tokens, persons, validate, edit-window, rate-limit
│       ├── plugins/     auth (OIDC / dev cookie)
│       ├── routes/      me, trips, fillings, reservations, cars, persons, admin, qr, dev-login
│       └── scripts/     seed
├── deploy/              systemd unit, pm2 alternative, deploy script, smoke test, runbook
├── docs/                API + admin documentation
└── public/              favicon, robots.txt, .well-known/security.txt
```

## Quick start (development)

```bash
# npm needs --legacy-peer-deps: vite 8 vs @vitejs/plugin-react peer-range conflict
npm install --legacy-peer-deps && (cd server && npm install --legacy-peer-deps)
DEV_MODE=1 npm run server:dev    # API on :3000 with cookie login
npm run dev                      # UI on :5173, proxies /api → :3000
```

`DEV_MODE=1` is required locally: without it the server expects Authentik
credentials and refuses to start. In DEV_MODE the login screen lets you pick an
existing user. A fresh database has no users yet — create test users with
`POST /api/auth/dev/persons` (`{"name": "…", "is_admin": true}`); that endpoint
is only registered under DEV_MODE. No Authentik needed.

Or the API standalone: `cd server && npm run dev` (Node ≥ 23.6 runs TypeScript natively).

## Tests & checks

```bash
npm test                 # frontend (vitest: saldo helpers)
npm run server:test      # backend (node:test: saldo, edit window, QR, E2E)
npm run server:typecheck # backend tsc --noEmit
npm run lint             # eslint
```

## Production

1. Copy `server/.env.example` → `server/.env` (chmod 600) and fill in:
   `AUTHENTIK_CLIENT_ID`, `AUTHENTIK_CLIENT_SECRET`, `AUTHENTIK_ISSUER`,
   `SESSION_SECRET` and `APP_BASE_URL` (the external origin the app is served at,
   e.g. `https://benzine.example.com`). Optional: `ADMIN_GROUP` (default
   `benzine-admins`), `APP_TIMEZONE` (default `Europe/Amsterdam`),
   `AUTH_FORM_ACTION_ORIGIN` (default = issuer origin), `PORT`, `DB_PATH`.
2. `npm install --legacy-peer-deps && npm run build` (builds the client into `dist/`).
3. `npm run server:start` — the API serves `dist/` itself (single process, port 3000).
4. Register the OIDC redirect URI in Authentik as **`${APP_BASE_URL}/callback`** —
   exactly, without any `/api/auth` prefix (a suffix causes a Redirect URI Error).
5. Run it under `deploy/benzine.service` (systemd). `deploy/deploy.sh` automates
   pull → install → build → restart, `deploy/smoke.sh` verifies a running server.
   A pm2 alternative lives in `deploy/ecosystem.config.cjs` (use one or the other).

## API (summary)

Public (no auth):

- `GET /api/health`, `GET /api/auth/config` (login mode for the frontend)
- `GET /api/qr/:token` — resolves a QR token (person, saldo, cars, recent trips)
- `POST /api/qr/:token/trips`, `POST /api/qr/:token/fillings` — quick entry as
  the token's person (rate limited)

Authenticated:

- `GET /api/me` — current user, saldo (total across cars), cars, recent trips
- `GET|POST /api/trips`, `PATCH|DELETE /api/trips/:id` — owner within the 1-hour
  edit window, admin afterwards
- `GET|POST /api/fillings`, `PATCH|DELETE /api/fillings/:id` — same 1-hour window
- `GET /api/cars`; `POST|PATCH|DELETE /api/cars[/:id]` — admin
- `GET|POST /api/reservations`, `PATCH|DELETE /api/reservations/:id` — owner or admin
- `GET /api/persons`; `PATCH /api/persons/:id` (`is_admin`) — admin

Admin:

- `GET /api/admin/audit`, `GET /api/admin/export?format=csv|json`
- `GET|POST|DELETE /api/admin/persons/:id/token` (QR tokens)
- `DELETE /api/admin/persons/:id` (cascades the person's data; not yourself)

Full details: `docs/api-admin.md`.
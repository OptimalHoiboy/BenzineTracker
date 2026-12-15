# ⛽ BenzineTracker

Fuel-cost splitting for shared cars. Track who drove what, keep a **liter saldo**
per person, split fairly — no prices, just kilometers and fuel.

## How it works

- Every **trip** (km + car, optional per-trip consumption override) consumes fuel:
  `km / 100 × consumption` (override, else the car's average).
- Every **filling** (liters) adds to your saldo.
- `saldo = Σ filled liters − Σ consumed liters`
  Example: 100 km at 5.5 L/100 km → −5.5 L; tank 10 L → **+4.5 L**.
- **Reservations**: book a car up to 6 months ahead (no overlaps per car).
- **QR links**: each person has a personal token → public page to log trips/fillings
  without an account. Regenerable by the user or an admin.
- **Admin**: grant/revoke admin, audit log, CSV/JSON export. Trips are editable by
  their owner for **1 hour** after entry; after that only admins can.

## Stack

| Layer    | Tech                                          |
|----------|-----------------------------------------------|
| Frontend | React 18, Vite, TypeScript, Tailwind, shadcn/ui |
| Backend  | Express, better-sqlite3, TypeScript (Node ≥ 23.6 native TS) |
| Auth     | Authentik (OIDC) — or DEV_MODE cookie         |
| Tests    | vitest (frontend), node:test (backend)        |

## Project layout

```
├── src/                 frontend (React SPA)
│   ├── api/             client.ts, types.ts, errors.ts
│   ├── components/
│   │   ├── app/         app-specific components (TripForm, SaldoCard)
│   │   └── ui/          shadcn/ui primitives
│   ├── hooks/           use-me
│   ├── lib/             utils, saldo helpers (+ tests)
│   ├── views/           Dashboard, Calendar, Charts, Admin, QrPage, Login
│   └── test/            vitest setup
├── server/              backend (Express API)
│   └── src/
│       ├── index.ts     entry point
│       ├── app.ts       app factory (mounts auth + routes + static)
│       ├── config.ts    env config
│       ├── db/          client.ts, schema.sql
│       ├── lib/         saldo, audit, csv, tokens, persons, validate, edit-window
│       ├── plugins/     auth (OIDC / dev cookie)
│       ├── routes/      me, trips, fillings, reservations, cars, persons, admin, qr, dev-login
│       └── scripts/     seed
├── deploy/              systemd, nginx, backup, deploy.sh, smoke test
├── docs/                API + admin documentation
└── public/              favicon, robots.txt
```

## Quick start (development)

```bash
npm install && (cd server && npm install)   # dependencies
npm run server:dev                          # API on :3000 (DEV_MODE)
npm run dev                                 # UI on :5173, proxies /api → :3000
```

Or the API standalone: `cd server && npm run dev` (Node ≥ 23.6 runs TypeScript natively).
In DEV_MODE the login screen lets you pick a user (Kai / Zusje) — no Authentik needed.

## Tests & checks

```bash
npm test                 # frontend (vitest: saldo helpers)
npm run server:test      # backend (node:test: saldo, edit window, QR, E2E)
npm run server:typecheck # backend tsc --noEmit
npm run lint             # eslint
```

## Production

1. Copy `server/.env.example` → `server/.env` and fill in the Authentik values
   (`AUTHENTIK_CLIENT_ID`, `AUTHENTIK_CLIENT_SECRET`, `SESSION_SECRET`).
2. `npm run build` (builds the client into `dist/`).
3. `npm run server:start` — the API serves `dist/` itself (single process, port 3000).
4. Put a reverse proxy in front (see `deploy/nginx-benzine.conf`); the OIDC
   redirect URI must be `https://<host>/api/auth/callback`.
5. `deploy/` contains a systemd unit, deploy script, backup script and smoke test.

## API (summary)

- `GET /api/me` — current user, saldo, cars, recent trips
- `GET|POST /api/trips`, `PATCH|DELETE /api/trips/:id`
- `GET|POST /api/fillings`, `PATCH|DELETE /api/fillings/:id`
- `GET /api/cars` (+ admin create/update)
- `GET|POST /api/reservations`, `DELETE /api/reservations/:id`
- `GET /api/qr/:token` (+ public trip/filling writes) — no auth
- Admin: `GET /api/admin/audit`, `POST /api/admin/persons/:id/token`,
  `GET /api/admin/export?format=csv|json`

Full details: `docs/api-admin.md`.

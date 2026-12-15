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

| Layer    | Tech                                  |
|----------|---------------------------------------|
| Backend  | Node.js, Express, better-sqlite3      |
| Frontend | React 18, Vite, react-router          |
| Auth     | Authentik (OIDC) — or DEV_MODE cookie |
| DB       | SQLite (WAL), schema auto-applied     |

## Quick start (development)

```bash
npm run setup          # installs server/ and client/ dependencies
npm run dev            # API on :3000 (DEV_MODE) + Vite on :5173
```

Or manually:

```bash
cd server && DEV_MODE=1 npm start        # API on :3000
cd client && npm run dev                 # UI on :5173, proxies /api → :3000
```

In DEV_MODE the login screen lets you pick a user (Kai / Zusje) — no Authentik needed.

## Production

1. Copy `server/.env.example` → `server/.env` and fill in the Authentik values
   (`AUTHENTIK_CLIENT_ID`, `AUTHENTIK_CLIENT_SECRET`, `SESSION_SECRET`).
2. `npm run build` (builds the client into `client/dist`).
3. `npm start` — the API serves `client/dist` itself (single process, port 3000).
4. Put a reverse proxy in front (see `deploy/nginx-benzine.conf`); the OIDC
   redirect URI must be `https://<host>/api/auth/callback`.
5. `deploy/` contains a systemd unit, deploy script, backup script and smoke test.

```bash
npm test               # backend test suite (saldo math, edit window, QR, E2E)
```

## Project layout

```
├── server/          Express API + SQLite (src/, db/schema.sql, test/)
├── client/          React SPA (src/views/, src/components/)
├── deploy/          systemd, nginx, backup, deploy.sh, smoke test
├── docs/            API + admin documentation
└── package.json     root scripts (setup/dev/build/test/start)
```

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

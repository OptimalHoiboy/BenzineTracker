# BenzineTracker — API & admin reference

Base: same origin as the app (e.g. `https://benzine.example.com`). Everything
except `GET /api/health`, `GET /api/auth/config` and the `/api/qr/*` routes
requires an authenticated session: an OIDC session cookie (login via
`${APP_BASE_URL}/login`, callback at `${APP_BASE_URL}/callback`), or — in
development only — a `DEV_MODE` cookie.

Admin endpoints additionally require the person to be an admin (membership of
the Authentik group `ADMIN_GROUP`, default `benzine-admins`). Non-admins get
`403`.

Conventions:

- Errors: JSON `{ "error": "<message>" }` with an appropriate status
  (400 bad input, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict).
- Unknown `/api/*` paths return a JSON 404 (they never fall through to the SPA).
- All timestamps ISO-8601; dates are calendar dates (`YYYY-MM-DD`) interpreted
  in `APP_TIMEZONE` (default `Europe/Amsterdam`).
- Rate limiting (fixed window, per IP): QR reads 30/min, QR writes 10/min.

## Public endpoints

### GET /api/health

`{ "ok": true, "ts": "2026-12-19T10:00:00Z" }`

### GET /api/auth/config

`{ "dev": false }` — tells the frontend whether it runs in DEV_MODE (used for
mode-aware logout).

### QR quick entry (no auth, rate limited)

- `GET /api/qr/:token` →
  ```json
  { "person_name": "…", "saldo_liters": 4.5, "cars": [...], "trips_recent": [...] }
  ```
  An invalid or revoked token returns the same `404` as each other (no
  validation oracle).
- `POST /api/qr/:token/trips` — body `{ car_id, date, km, l_100km_override? }`
  → `201 { "id": 42, "saldo_liters": 4.5 }`
- `POST /api/qr/:token/fillings` — body `{ car_id, date, liters }`
  → `201 { "id": 7, "saldo_liters": 14.5 }`

  A QR write must contain either `km` (trip) or `liters` (filling), not both
  (400 otherwise). Tokens are ~192-bit random; only admins can manage them
  (below).

## Me

### GET /api/me

`{ "person": { "id", "name", "is_admin" }, "saldo_liters": 4.5, "cars": [...], "recent_trips": [...] }`

`saldo_liters` is the total across all cars; per-car saldo is computed
client-side from trips/fillings.

## Trips & fillings (authenticated)

- `GET /api/trips` — supports `?car_id=`.
- `POST /api/trips` — body `{ car_id, date, km, l_100km_override? }`.
- `PATCH|DELETE /api/trips/:id` — editable by the owner within **1 hour** of
  `created_at` (edit-window lib); outside the window only admins.
- `GET /api/fillings`, `POST /api/fillings` — body `{ car_id, date, liters }`.
- `PATCH|DELETE /api/fillings/:id` — same 1-hour owner window as trips.

Every mutation is audit-logged.

## Cars

- `GET /api/cars` — every authenticated user.
- `POST /api/cars` — admin. Body `{ name, avg_l_100km }`.
- `PATCH /api/cars/:id` — admin.
- `DELETE /api/cars/:id` — admin; rejected (400) while trips are still attached.

## Reservations

- `GET /api/reservations` — all reservations (the UI lists only today+future).
- `POST /api/reservations` — body `{ car_id, date_start, date_end, start_time?, end_time?, note? }`.
  - Max 6 months ahead (400 otherwise).
  - `start_time`/`end_time` are `HH:MM` and only allowed for single-day
    bookings (400 otherwise); `end_time >= start_time`.
  - Overlap is checked per car: a booking without times = whole day and blocks
    the day; two time-bound bookings may share a day when their times don't
    intersect. Conflict → `409 { "error": "…", "conflicting_id": 3 }`.
- `PATCH /api/reservations/:id` — owner or admin (admins may also reassign
  `person_id`). Same date/time validation as POST.
- `DELETE /api/reservations/:id` — owner or admin (403 `not your reservation`
  for others' bookings).

## Persons

- `GET /api/persons` — every authenticated user.
- `PATCH /api/persons/:id` — admin. Body `{ is_admin: true|false }`;
  audit-logged as `person.admin`.
- Note: OIDC users are auto-created on first login, so deleting a person only
  sticks until that person logs in again (they are re-created from the identity
  claims).

## Admin

### GET /api/admin/audit

Audit log, newest first: `[ { "id", "at", "actor", "action", "detail" }, … ]`
(`?limit=` optional, default 100, max 500).

Observed actions include: `trip.update`, `trip.delete`, `filling.update`,
`filling.delete`, `reservation.create`, `reservation.update`,
`reservation.delete`, `person.admin`, `person.deleted`, `person.identity_claimed`,
`qr.trip`, `qr.filling`, `token.generate`, `token.revoke`.

### GET /api/admin/persons/:id/token

Current QR token for a person (null when revoked / never generated):

```json
{ "person_id": 1, "token": "…", "qr_url": "/qr/…" }
```

### POST /api/admin/persons/:id/token

Generate (or regenerate) a QR token. **The previous token is revoked** — an old
QR link/screenshot stops working immediately:

```json
{ "person_id": 1, "token": "…", "qr_url": "/qr/…" }
```

### DELETE /api/admin/persons/:id/token

Revoke the person's token entirely → `{ "ok": true }`.

### DELETE /api/admin/persons/:id

Delete a person **including all their data** (tokens, trips, fillings,
reservations) in one transaction → `{ "ok": true }`.
- Deleting yourself is refused (404).
- Audit-logged as `person.deleted`.
- OIDC users are re-created on their next login (see Persons above).

### GET /api/admin/export?format=json|csv

- `format=json` (default): `{ "trips": [...], "fillings": [...] }`.
- `format=csv`: a trips block, a blank line, then a fillings block — each block
  with its own header row.
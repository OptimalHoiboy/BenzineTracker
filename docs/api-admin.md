# Admin API — expected endpoints (contract for backend agent)

Base: same origin as the app (e.g. `https://benzine.kaisystems.nl`). All admin
endpoints require an authenticated session whose Authentik group claims include
the `ADMIN_GROUP` (`benzine-admins` by default). Non-admins get `403`.

Conventions:
- Auth: session cookie set after OIDC callback (`/api/auth/callback`), or
  `DEV_MODE=1` cookie in development.
- Errors: JSON `{ "error": "<message>" }` with appropriate HTTP status
  (401 unauthenticated, 403 not admin, 404 not found, 400 bad input).
- All timestamps ISO-8601 UTC.

## GET /api/admin/audit

Paginated audit log of admin-level actions (deletes/edits outside the 1h window,
permission grants).

Query params: `?page=1&limit=50&person_id=&action=` (all optional)

Response 200:
```json
{
  "items": [
    {
      "id": 123,
      "at": "2026-12-15T10:00:00Z",
      "actor_person_id": 1,
      "actor_name": "Kai",
      "action": "trip.delete",
      "target": "trip:456",
      "detail": "deleted trip 2026-12-01 Polo 42km"
    }
  ],
  "page": 1,
  "limit": 50,
  "total": 137
}
```

## GET /api/admin/persons

List all persons with roles and current saldo summary.

Response 200:
```json
{
  "items": [
    { "id": 1, "name": "Kai", "is_admin": true, "saldo_liters": -12.5 }
  ]
}
```

## POST /api/admin/persons/:id/token

Mint or rotate a share/QR token for a person (used by the "deelink" / QR flow).
Body: optional `{ "ttl_days": 30 }`.

Response 200:
```json
{ "person_id": 1, "token": "…", "expires_at": "2027-01-14T00:00:00Z" }
```

## GET /api/admin/export?format=csv|json

Full data export. `format` defaults to `csv`; `json` returns all tables.

- `format=csv`: `Content-Type: text/csv`, one file per entity OR a single
  combined file with a leading `# table:` comment row — document whichever you
  pick. Recommend separate downloads via `?format=csv&table=trips`.
- `format=json`: `Content-Type: application/json`:
```json
{
  "persons": [], "cars": [], "trips": [], "fillings": [],
  "reservations": [], "exported_at": "2026-12-15T10:00:00Z"
}
```

Add `Content-Disposition: attachment; filename="benzine-export.<ext>"`.

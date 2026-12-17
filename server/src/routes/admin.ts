import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { getPerson, listAudit, getTokenRow, deletePerson } from '../db/client.ts'
import { regenerateToken, revokeToken } from '../lib/tokens.ts'
import { audit } from '../lib/audit.ts'
import { toCsv } from '../lib/csv.ts'
import { saldoForPerson } from '../lib/saldo.ts'
import { listTrips, listFillings } from '../db/client.ts'
import { requireAdmin, requireAuth } from '../plugins/auth.ts'
import { notFound, posInt } from '../lib/validate.ts'

export function registerAdmin(app: Express, db: Db): void {
  app.get('/api/admin/audit', requireAuth, requireAdmin, (req, res) => {
    const q = req.query as Record<string, string | undefined>
    const limit = q.limit ? Math.min(posInt(q.limit, 'limit'), 500) : 100
    res.json(listAudit(db, limit))
  })

  // Current QR token for a person (null when revoked / never generated).
  app.get('/api/admin/persons/:id/token', requireAuth, requireAdmin, (req, res) => {
    const row = getPerson(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('person not found')
    const tokenRow = getTokenRow(db, row.id)
    res.json({ person_id: row.id, token: tokenRow?.token ?? null, qr_url: tokenRow ? `/qr/${tokenRow.token}` : null })
  })

  // Generate (or regenerate) a QR token — old token is invalidated.
  app.post('/api/admin/persons/:id/token', requireAuth, requireAdmin, (req, res) => {
    const row = getPerson(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('person not found')
    const token = regenerateToken(db, row.id, req.person!.name)
    res.json({ person_id: row.id, token, qr_url: `/qr/${token}` })
  })

  // Revoke a person's QR token entirely (no valid QR anymore).
  app.delete('/api/admin/persons/:id/token', requireAuth, requireAdmin, (req, res) => {
    const row = getPerson(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('person not found')
    revokeToken(db, row.id, req.person!.name)
    res.json({ ok: true })
  })

  // Delete a person incl. their data (tokens, trips, fillings, reservations).
  app.delete('/api/admin/persons/:id', requireAuth, requireAdmin, (req, res) => {
    const id = posInt(req.params.id, 'id')
    if (id === req.person!.id) throw notFound('cannot delete yourself')
    const row = getPerson(db, id)
    if (!row) throw notFound('person not found')
    deletePerson(db, id)
    audit(db, req.person!.name, 'person.deleted', `person ${id} (${row.name})`)
    res.json({ ok: true })
  })

  app.get('/api/admin/export', requireAuth, requireAdmin, (req, res) => {
    const q = req.query as Record<string, string | undefined>
    const fmt = (q.format || 'json').toLowerCase()
    const trips = listTrips(db, { limit: 100000 })
    const fillings = listFillings(db, { limit: 100000 })
    if (fmt === 'json') {
      res.type('application/json').json({ trips, fillings })
      return
    }
    res.type('text/csv').send(
      toCsv(trips as unknown as Record<string, unknown>[], [
        'id', 'person_id', 'person_name', 'car_id', 'car_name', 'date', 'km', 'l_100km_override', 'created_at',
      ]) + '\n\n' +
      toCsv(fillings as unknown as Record<string, unknown>[], [
        'id', 'person_id', 'person_name', 'car_id', 'car_name', 'date', 'liters', 'created_at',
      ]),
    )
  })
}

export { saldoForPerson }

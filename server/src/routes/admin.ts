import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { getPerson, listAudit } from '../db/client.ts'
import { regenerateToken } from '../lib/tokens.ts'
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

  app.post('/api/admin/persons/:id/token', requireAuth, requireAdmin, (req, res) => {
    const row = getPerson(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('person not found')
    const token = regenerateToken(db, row.id, req.person!.name)
    res.json({ person_id: row.id, token, qr_url: `/qr/${token}` })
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

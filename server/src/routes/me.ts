import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { listCars, listTrips } from '../db/client.ts'
import { saldoForPerson } from '../lib/saldo.ts'
import { requireAuth } from '../plugins/auth.ts'

export function registerMe(app: Express, db: Db): void {
  app.get('/api/me', requireAuth, (req, res) => {
    const p = req.person!
    res.json({
      person: { id: p.id, name: p.name, is_admin: !!p.is_admin },
      saldo_liters: saldoForPerson(db, p.id),
      cars: listCars(db),
      recent_trips: listTrips(db, { personId: p.id, limit: 20 }),
    })
  })
}

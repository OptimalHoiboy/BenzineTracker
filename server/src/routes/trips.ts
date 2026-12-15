import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { deleteTrip, getCar, getTrip, insertTrip, listTrips, updateTrip } from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import { canEditOwnRow } from '../lib/edit-window.ts'
import { saldoForPerson } from '../lib/saldo.ts'
import { requireAuth } from '../plugins/auth.ts'
import { badRequest, isoDate, notFound, optPosNumber, posInt, posNumber } from '../lib/validate.ts'
import type { TripRow } from '../types.ts'

export function registerTrips(app: Express, db: Db): void {
  app.get('/api/trips', requireAuth, (req, res) => {
    const q = req.query as Record<string, string | undefined>
    res.json(listTrips(db, {
      personId: q.person_id ? posInt(q.person_id, 'person_id') : undefined,
      carId: q.car_id ? posInt(q.car_id, 'car_id') : undefined,
      limit: q.limit ? Math.min(posInt(q.limit, 'limit'), 1000) : 200,
    }))
  })

  app.post('/api/trips', requireAuth, (req, res) => {
    const me = req.person!
    const b = (req.body ?? {}) as Record<string, unknown>
    const personId = me.is_admin && b.person_id ? posInt(b.person_id, 'person_id') : me.id
    const carId = posInt(b.car_id, 'car_id')
    const date = isoDate(b.date, 'date')
    const km = posNumber(b.km, 'km')
    const override = optPosNumber(b.l_100km_override, 'l_100km_override')
    if (!getCar(db, carId)) throw badRequest('unknown car_id')
    const id = insertTrip(db, { personId, carId, date, km, l100kmOverride: override })
    audit(db, me.name, 'trip.create', `trip ${id}: person=${personId} car=${carId} km=${km}`)
    res.status(201).json({ id, saldo_liters: saldoForPerson(db, personId) })
  })

  app.patch('/api/trips/:id', requireAuth, (req, res) => {
    const me = req.person!
    const row = getTrip(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('trip not found')
    const perm = canEditOwnRow(db, row, me)
    if (!perm.ok) {
      res.status(perm.status!).json({ error: perm.error })
      return
    }
    const b = (req.body ?? {}) as Record<string, unknown>
    const km = b.km !== undefined ? posNumber(b.km, 'km') : row.km
    const carId = b.car_id !== undefined ? posInt(b.car_id, 'car_id') : row.car_id
    const date = b.date !== undefined ? isoDate(b.date, 'date') : row.date
    const override = b.l_100km_override !== undefined
      ? optPosNumber(b.l_100km_override, 'l_100km_override')
      : row.l_100km_override
    updateTrip(db, row.id, { carId, date, km, l100kmOverride: override })
    audit(db, me.name, 'trip.update', `trip ${row.id}`)
    res.json({ id: row.id, saldo_liters: saldoForPerson(db, row.person_id) })
  })

  app.delete('/api/trips/:id', requireAuth, (req, res) => {
    const me = req.person!
    const row = getTrip(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('trip not found')
    const perm = canEditOwnRow(db, row, me)
    if (!perm.ok) {
      res.status(perm.status!).json({ error: perm.error })
      return
    }
    deleteTrip(db, row.id)
    audit(db, me.name, 'trip.delete', `trip ${row.id}`)
    res.json({ ok: true, saldo_liters: saldoForPerson(db, row.person_id) })
  })
}

export type { TripRow }

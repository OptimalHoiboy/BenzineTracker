import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import {
  deleteReservation, findOverlappingReservation, getCar, getReservation, insertReservation, listReservations,
} from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import { requireAuth } from '../plugins/auth.ts'
import { badRequest, isoDate, notFound, posInt } from '../lib/validate.ts'

const MAX_AHEAD_MS = 1000 * 60 * 60 * 24 * 31 * 6 // ~6 months

export function registerReservations(app: Express, db: Db): void {
  app.get('/api/reservations', requireAuth, (_req, res) => {
    res.json(listReservations(db))
  })

  app.post('/api/reservations', requireAuth, (req, res) => {
    const me = req.person!
    const b = (req.body ?? {}) as Record<string, unknown>
    const carId = posInt(b.car_id, 'car_id')
    const personId = me.is_admin && b.person_id ? posInt(b.person_id, 'person_id') : me.id
    const start = isoDate(b.date_start, 'date_start')
    const end = isoDate(b.date_end, 'date_end')
    if (Date.parse(end) < Date.parse(start)) throw badRequest('date_end must be >= date_start')
    if (Date.parse(start) - Date.now() > MAX_AHEAD_MS) throw badRequest('max 6 months ahead')
    if (!getCar(db, carId)) throw badRequest('unknown car_id')
    const overlap = findOverlappingReservation(db, carId, start, end)
    if (overlap) {
      res.status(409).json({ error: 'reservation overlaps an existing one for this car', conflicting_id: overlap.id })
      return
    }
    const note = typeof b.note === 'string' ? b.note.slice(0, 500) : null
    const id = insertReservation(db, { carId, personId, dateStart: start, dateEnd: end, note })
    audit(db, me.name, 'reservation.create', `reservation ${id}: car=${carId} ${start}..${end}`)
    res.status(201).json({ id })
  })

  app.delete('/api/reservations/:id', requireAuth, (req, res) => {
    const me = req.person!
    const row = getReservation(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('reservation not found')
    if (!me.is_admin && row.person_id !== me.id) {
      res.status(403).json({ error: 'not your reservation' })
      return
    }
    deleteReservation(db, row.id)
    audit(db, me.name, 'reservation.delete', `reservation ${row.id}`)
    res.json({ ok: true })
  })
}

import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import {
  deleteReservation,
  findOverlappingReservation,
  getCar,
  getPerson,
  getReservation,
  insertReservation,
  listReservations,
  updateReservation,
} from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import { requireAuth } from '../plugins/auth.ts'
import { badRequest, isoDate, notFound, posInt } from '../lib/validate.ts'

const MAX_AHEAD_MS = 1000 * 60 * 60 * 24 * 31 * 6 // ~6 months

/** Normalise to YYYY-MM-DD — date part of a datetime or a plain date. */
const day = (v: string) => v.slice(0, 10)

/** Validate an 'HH:MM' time string. */
const time = (v: unknown, field: string): string | null => {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string' || !/^\d{2}:\d{2}$/.test(v)) throw badRequest(`invalid ${field}, expected HH:MM`)
  const [h, m] = v.split(':').map(Number)
  if (h > 23 || m > 59) throw badRequest(`invalid ${field}, expected HH:MM`)
  return v
}

export function registerReservations(app: Express, db: Db): void {
  app.get('/api/reservations', requireAuth, (_req, res) => {
    res.json(listReservations(db))
  })

  app.post('/api/reservations', requireAuth, (req, res) => {
    const me = req.person!
    const b = (req.body ?? {}) as Record<string, unknown>
    const carId = posInt(b.car_id, 'car_id')
    const personId = me.is_admin && b.person_id ? posInt(b.person_id, 'person_id') : me.id
    const start = day(isoDate(b.date_start, 'date_start'))
    const end = day(isoDate(b.date_end, 'date_end'))
    if (Date.parse(end) < Date.parse(start)) throw badRequest('date_end must be >= date_start')
    if (Date.parse(start) - Date.now() > MAX_AHEAD_MS) throw badRequest('max 6 months ahead')
    if (!getCar(db, carId)) throw badRequest('unknown car_id')
    const overlap = findOverlappingReservation(db, carId, start, end)
    if (overlap) {
      res.status(409).json({ error: 'reservation overlaps an existing one for this car', conflicting_id: overlap.id })
      return
    }
    const note = typeof b.note === 'string' ? b.note.slice(0, 500) : null
    const startTime = time(b.start_time, 'start_time')
    const endTime = time(b.end_time, 'end_time')
    // Same-day hourly booking: start date must equal end date when either time is set.
    if ((startTime || endTime) && start !== end) {
      throw badRequest('start_time/end_time require a single-day booking')
    }
    if (startTime && endTime && endTime < startTime) {
      throw badRequest('end_time must be >= start_time')
    }
    const id = insertReservation(db, { carId, personId, dateStart: start, dateEnd: end, startTime, endTime, note })
    audit(db, me.name, 'reservation.create', `reservation ${id}: car=${carId} ${start}..${end}`)
    res.status(201).json({ id })
  })

  app.patch('/api/reservations/:id', requireAuth, (req, res) => {
    const me = req.person!
    const row = getReservation(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('reservation not found')
    // Users may edit their own; admins may edit anyone's.
    if (!me.is_admin && row.person_id !== me.id) {
      res.status(403).json({ error: 'not your reservation' })
      return
    }
    const b = (req.body ?? {}) as Record<string, unknown>
    const carId = b.car_id !== undefined ? posInt(b.car_id, 'car_id') : row.car_id
    if (!getCar(db, carId)) throw badRequest('unknown car_id')
    const start = b.date_start !== undefined ? day(isoDate(b.date_start, 'date_start')) : row.date_start
    const end = b.date_end !== undefined ? day(isoDate(b.date_end, 'date_end')) : row.date_end
    if (Date.parse(end) < Date.parse(start)) throw badRequest('date_end must be >= date_start')
    if (Date.parse(start) - Date.now() > MAX_AHEAD_MS) throw badRequest('max 6 months ahead')
    // Re-check overlap, excluding this reservation itself.
    const overlap = db
      .prepare('SELECT id FROM reservations WHERE car_id = ? AND id != ? AND date_start <= ? AND date_end >= ?')
      .get(carId, row.id, end, start) as { id: number } | undefined
    if (overlap) {
      res.status(409).json({ error: 'reservation overlaps an existing one for this car', conflicting_id: overlap.id })
      return
    }
    // Admins can reassign to another person; regular users cannot.
    const personId = me.is_admin && b.person_id !== undefined ? posInt(b.person_id, 'person_id') : undefined
    if (personId !== undefined && !getPerson(db, personId)) throw badRequest('unknown person_id')
    const note = b.note !== undefined ? (typeof b.note === 'string' ? b.note.slice(0, 500) : null) : undefined
    const startTime = b.start_time !== undefined ? time(b.start_time, 'start_time') : row.start_time
    const endTime = b.end_time !== undefined ? time(b.end_time, 'end_time') : row.end_time
    if ((startTime || endTime) && start !== end) {
      throw badRequest('start_time/end_time require a single-day booking')
    }
    if (startTime && endTime && endTime < startTime) {
      throw badRequest('end_time must be >= start_time')
    }
    updateReservation(db, row.id, { carId, personId, dateStart: start, dateEnd: end, startTime, endTime, note })
    audit(db, me.name, 'reservation.update', `reservation ${row.id}`)
    res.json({ id: row.id })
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
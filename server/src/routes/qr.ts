// Public QR-token endpoints — NO auth. The token IS the credential.
import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { getCar, insertFilling, insertTrip, listTrips } from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import { saldoForPerson } from '../lib/saldo.ts'
import { personByToken } from '../lib/tokens.ts'
import { badRequest, isoDate, notFound, optPosNumber, posInt, posNumber } from '../lib/validate.ts'
import type { PersonRow } from '../types.ts'

function personFor(db: Db, token: string): PersonRow {
  const person = personByToken(db, token)
  if (!person) throw notFound('invalid or revoked token')
  return person
}

export function registerQr(app: Express, db: Db): void {
  app.get('/api/qr/:token', (req, res) => {
    const person = personFor(db, req.params.token)
    res.json({
      person_name: person.name,
      saldo_liters: saldoForPerson(db, person.id),
      cars: db.prepare('SELECT id, name, avg_l_100km FROM cars ORDER BY id').all(),
      trips_recent: listTrips(db, { personId: person.id, limit: 20 }),
    })
  })

  const write = (req: { params: { token: string }; body: unknown }, res: {
    status(code: number): { json(body: unknown): void }
  }): void => {
    const person = personFor(db, req.params.token)
    const b = (req.body ?? {}) as Record<string, unknown>
    const carId = posInt(b.car_id, 'car_id')
    if (!getCar(db, carId)) throw badRequest('unknown car_id')
    const date = isoDate(b.date, 'date').slice(0, 10)
    if (b.km !== undefined && b.km !== null && b.km !== '') {
      const km = posNumber(b.km, 'km')
      const override = optPosNumber(b.l_100km_override, 'l_100km_override')
      const id = insertTrip(db, { personId: person.id, carId, date, km, l100kmOverride: override })
      audit(db, person.name, 'qr.trip', `trip ${id}`)
      res.status(201).json({ id, saldo_liters: saldoForPerson(db, person.id) })
      return
    }
    if (b.liters !== undefined && b.liters !== null && b.liters !== '') {
      const liters = posNumber(b.liters, 'liters')
      const id = insertFilling(db, { personId: person.id, carId, date, liters })
      audit(db, person.name, 'qr.filling', `filling ${id}`)
      res.status(201).json({ id, saldo_liters: saldoForPerson(db, person.id) })
      return
    }
    throw badRequest('body must contain either km (trip) or liters (filling)')
  }

  app.post('/api/qr/:token/trips', (req, res) => write(req, res))
  app.post('/api/qr/:token/fillings', (req, res) => write(req, res))
}

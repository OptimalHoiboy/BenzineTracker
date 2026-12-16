import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { deleteCar, listCars } from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import { requireAdmin, requireAuth } from '../plugins/auth.ts'
import { notFound, posNumber, requiredString } from '../lib/validate.ts'
import type { CarRow } from '../types.ts'

export function registerCars(app: Express, db: Db): void {
  app.get('/api/cars', requireAuth, (_req, res) => {
    res.json(listCars(db))
  })

  app.post('/api/cars', requireAuth, requireAdmin, (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>
    const name = requiredString(b.name, 'name')
    const avg = posNumber(b.avg_l_100km, 'avg_l_100km')
    const info = db.prepare('INSERT INTO cars (name, avg_l_100km) VALUES (?, ?)').run(name, avg)
    const id = Number(info.lastInsertRowid)
    audit(db, req.person!.name, 'car.create', `car ${id}: ${name}`)
    res.status(201).json({ id, name, avg_l_100km: avg })
  })

  app.patch('/api/cars/:id', requireAuth, requireAdmin, (req, res) => {
    const id = posNumber(req.params.id, 'id')
    const row = db.prepare('SELECT * FROM cars WHERE id = ?').get(id) as CarRow | undefined
    if (!row) throw notFound('car not found')
    const b = (req.body ?? {}) as Record<string, unknown>
    const name = b.name !== undefined ? requiredString(b.name, 'name') : row.name
    const avg = b.avg_l_100km !== undefined ? posNumber(b.avg_l_100km, 'avg_l_100km') : row.avg_l_100km
    db.prepare('UPDATE cars SET name = ?, avg_l_100km = ? WHERE id = ?').run(name, avg, row.id)
    audit(db, req.person!.name, 'car.update', `car ${row.id}`)
    res.json({ id: row.id, name, avg_l_100km: avg })
  })

  app.delete('/api/cars/:id', requireAuth, requireAdmin, (req, res) => {
    const id = posNumber(req.params.id, 'id')
    const row = db.prepare('SELECT * FROM cars WHERE id = ?').get(id) as CarRow | undefined
    if (!row) throw notFound('car not found')
    const refs = db
      .prepare(
        'SELECT (SELECT COUNT(*) FROM trips WHERE car_id = ?) + (SELECT COUNT(*) FROM fillings WHERE car_id = ?) + (SELECT COUNT(*) FROM reservations WHERE car_id = ?) AS n',
      )
      .get(id, id, id) as { n: number }
    if (refs.n > 0) {
      res.status(409).json({ error: `car has ${refs.n} related records (trips/fillings/reservations) — delete those first` })
      return
    }
    deleteCar(db, id)
    audit(db, req.person!.name, 'car.delete', `car ${id}: ${row.name}`)
    res.json({ ok: true })
  })
}
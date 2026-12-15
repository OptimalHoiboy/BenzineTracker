import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { deleteFilling, getCar, getFilling, insertFilling, listFillings, updateFilling } from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import { canEditOwnRow } from '../lib/edit-window.ts'
import { saldoForPerson } from '../lib/saldo.ts'
import { requireAuth } from '../plugins/auth.ts'
import { badRequest, isoDate, notFound, posInt, posNumber } from '../lib/validate.ts'

export function registerFillings(app: Express, db: Db): void {
  app.get('/api/fillings', requireAuth, (req, res) => {
    const q = req.query as Record<string, string | undefined>
    res.json(listFillings(db, {
      personId: q.person_id ? posInt(q.person_id, 'person_id') : undefined,
      carId: q.car_id ? posInt(q.car_id, 'car_id') : undefined,
      limit: q.limit ? Math.min(posInt(q.limit, 'limit'), 1000) : 200,
    }))
  })

  app.post('/api/fillings', requireAuth, (req, res) => {
    const me = req.person!
    const b = (req.body ?? {}) as Record<string, unknown>
    const personId = me.is_admin && b.person_id ? posInt(b.person_id, 'person_id') : me.id
    const carId = posInt(b.car_id, 'car_id')
    const date = isoDate(b.date, 'date')
    const liters = posNumber(b.liters, 'liters')
    if (!getCar(db, carId)) throw badRequest('unknown car_id')
    const id = insertFilling(db, { personId, carId, date, liters })
    audit(db, me.name, 'filling.create', `filling ${id}: person=${personId} car=${carId} liters=${liters}`)
    res.status(201).json({ id, saldo_liters: saldoForPerson(db, personId) })
  })

  app.patch('/api/fillings/:id', requireAuth, (req, res) => {
    const me = req.person!
    const row = getFilling(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('filling not found')
    const perm = canEditOwnRow(db, row, me)
    if (!perm.ok) {
      res.status(perm.status!).json({ error: perm.error })
      return
    }
    const b = (req.body ?? {}) as Record<string, unknown>
    const liters = b.liters !== undefined ? posNumber(b.liters, 'liters') : row.liters
    const carId = b.car_id !== undefined ? posInt(b.car_id, 'car_id') : row.car_id
    const date = b.date !== undefined ? isoDate(b.date, 'date') : row.date
    updateFilling(db, row.id, { carId, date, liters })
    audit(db, me.name, 'filling.update', `filling ${row.id}`)
    res.json({ id: row.id, saldo_liters: saldoForPerson(db, row.person_id) })
  })

  app.delete('/api/fillings/:id', requireAuth, (req, res) => {
    const me = req.person!
    const row = getFilling(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('filling not found')
    const perm = canEditOwnRow(db, row, me)
    if (!perm.ok) {
      res.status(perm.status!).json({ error: perm.error })
      return
    }
    deleteFilling(db, row.id)
    audit(db, me.name, 'filling.delete', `filling ${row.id}`)
    res.json({ ok: true, saldo_liters: saldoForPerson(db, row.person_id) })
  })
}

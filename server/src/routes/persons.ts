import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { getPerson, listPersons, setPersonAdmin } from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import { requireAdmin, requireAuth } from '../plugins/auth.ts'
import { notFound, posInt } from '../lib/validate.ts'

export function registerPersons(app: Express, db: Db): void {
  app.get('/api/persons', requireAuth, (_req, res) => {
    res.json(listPersons(db).map((p) => ({ ...p, is_admin: !!p.is_admin })))
  })

  app.patch('/api/persons/:id', requireAuth, requireAdmin, (req, res) => {
    const row = getPerson(db, posInt(req.params.id, 'id'))
    if (!row) throw notFound('person not found')
    const b = (req.body ?? {}) as Record<string, unknown>
    const isAdmin = b.is_admin !== undefined ? !!b.is_admin : !!row.is_admin
    setPersonAdmin(db, row.id, isAdmin)
    audit(db, req.person!.name, 'person.admin', `person ${row.id} is_admin=${isAdmin}`)
    res.json({ id: row.id, is_admin: isAdmin })
  })
}

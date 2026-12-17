// DEV_MODE only: pick-a-person cookie login (no OIDC needed for local development).
import type { Express } from 'express'
import type { Db } from '../db/client.ts'
import { DEV_COOKIE } from '../plugins/auth.ts'
import { createPerson, setPersonAdmin } from '../db/client.ts'
import { audit } from '../lib/audit.ts'
import type { PersonRow } from '../types.ts'

export function registerDevLogin(app: Express, db: Db): void {
  app.get('/api/auth/dev/persons', (_req, res) => {
    res.json((db.prepare('SELECT id, name, is_admin FROM persons ORDER BY id').all() as PersonRow[])
      .map((p: PersonRow) => ({ ...p, is_admin: !!p.is_admin })))
  })

  app.post('/api/auth/dev/login', (req, res) => {
    const id = Number((req.body as { person_id?: unknown } | undefined)?.person_id)
    const person = Number.isInteger(id)
      ? (db.prepare('SELECT * FROM persons WHERE id = ?').get(id) as PersonRow | undefined)
      : undefined
    if (!person) {
      res.status(400).json({ error: 'unknown person_id' })
      return
    }
    res.cookie(DEV_COOKIE, String(person.id), {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 30 * 24 * 3600 * 1000,
    })
    res.json({ ok: true, person: { id: person.id, name: person.name, is_admin: !!person.is_admin } })
  })

  app.post('/api/auth/dev/logout', (_req, res) => {
    res.clearCookie(DEV_COOKIE)
    res.json({ ok: true })
  })

  // DEV_MODE only: create a new test person so you can exercise the app
  // with multiple users without going through OIDC.
  app.post('/api/auth/dev/persons', (req, res) => {
    const name = String((req.body as { name?: unknown } | undefined)?.name || '').trim()
    if (!name) {
      res.status(400).json({ error: 'name is required' })
      return
    }
    const isAdmin = !!(req.body as { is_admin?: boolean } | undefined)?.is_admin
    const person = createPerson(db, name, null, null)
    if (isAdmin && !person.is_admin) setPersonAdmin(db, person.id, true)
    audit(db, name, 'person.created', `dev-mode test user created (id ${person.id})`)
    res.json({ ok: true, person: { id: person.id, name: person.name, is_admin: isAdmin } })
  })
}

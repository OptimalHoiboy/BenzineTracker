import type { Db } from '../db/client.ts'
import { createPerson, getPersonByEmailOrUsername, setPersonAdmin } from '../db/client.ts'
import { audit } from './audit.ts'
import type { PersonRow } from '../types.ts'

/**
 * Map OIDC claims -> person row. Auto-creates unknown users; promotes admin group.
 * (Promotion only — a login never demotes an admin.)
 */
export function findOrCreatePersonFromOidc(db: Db, claims: Record<string, unknown>, adminGroup: string): PersonRow {
  const email = claims.email ? String(claims.email).toLowerCase() : null
  const username = claims.preferred_username ? String(claims.preferred_username) : null
  let person = getPersonByEmailOrUsername(db, email, username)
  if (!person) {
    const name = String(claims.name || claims.preferred_username || email || 'unknown')
    person = createPerson(db, name, email, username)
    audit(db, 'system', 'person.created', `auto-created from OIDC login: ${name}`)
  }
  if (adminGroup && claims.groups) {
    const groups = Array.isArray(claims.groups) ? claims.groups : [claims.groups]
    if (groups.map(String).includes(adminGroup) && !person.is_admin) {
      setPersonAdmin(db, person.id, true)
      audit(db, 'system', 'person.admin_promoted', `OIDC group claim ${adminGroup} for person ${person.id}`)
      person = { ...person, is_admin: 1 }
    }
  }
  return person
}

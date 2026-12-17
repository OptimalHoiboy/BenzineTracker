import type { Db } from '../db/client.ts'
import { createPerson, getPersonByEmailOrUsername, getPerson, setPersonAdmin, setPersonIdentity } from '../db/client.ts'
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
    // Seed rows (fixed ids 1/2 from schema.sql) have no email/username, so the
    // lookup above can never match them. Claim such a row when the display name
    // matches, instead of creating a duplicate user every login.
    const nameKey = String(claims.name || claims.preferred_username || '').trim().toLowerCase()
    if (nameKey) {
      const candidate = db
        .prepare('SELECT * FROM persons WHERE email IS NULL AND username IS NULL AND lower(name) = ?')
        .get(nameKey) as PersonRow | undefined
      if (candidate) {
        setPersonIdentity(db, candidate.id, email, username)
        audit(db, 'system', 'person.identity_claimed', `seed row ${candidate.id} claimed via OIDC login`)
        person = getPerson(db, candidate.id)
      }
    }
  }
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

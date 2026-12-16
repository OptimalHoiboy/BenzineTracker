import { randomBytes } from 'node:crypto'
import type { Db } from '../db/client.ts'
import { deleteTokensFor, getPersonByToken, insertToken, getTokenRow } from '../db/client.ts'
import { audit, nowIso } from './audit.ts'
import type { PersonRow } from '../types.ts'

export function newToken(): string {
  return randomBytes(24).toString('base64url')
}

export function ensureToken(db: Db, personId: number): string {
  const existing = getTokenRow(db, personId)
  if (existing) return existing.token
  const token = newToken()
  insertToken(db, personId, token, nowIso())
  return token
}

export function regenerateToken(db: Db, personId: number, actor: string | null): string {
  const token = newToken()
  deleteTokensFor(db, personId)
  insertToken(db, personId, token, nowIso())
  audit(db, actor, 'token.regenerated', `person_id=${personId}`)
  return token
}

export function revokeToken(db: Db, personId: number, actor: string | null): void {
  deleteTokensFor(db, personId)
  audit(db, actor, 'token.revoked', `person_id=${personId}`)
}

export function personByToken(db: Db, token: string): PersonRow | null {
  return getPersonByToken(db, token) ?? null
}

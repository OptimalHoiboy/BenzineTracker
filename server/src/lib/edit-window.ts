import type { Db } from '../db/client.ts'
import type { PersonRow } from '../types.ts'

export const EDIT_WINDOW_MS = 60 * 60 * 1000 // 1 hour

export interface Perm {
  ok: boolean
  status?: number
  error?: string
}

/**
 * Owner may edit/delete own row while it is < 1 hour old (based on created_at,
 * falling back to the row date); admins may edit/delete anything.
 */
export function canEditOwnRow(
  db: Db,
  row: { person_id: number; created_at?: string; date?: string },
  person: PersonRow | null,
  now = Date.now(),
): Perm {
  void db // kept for signature symmetry with older callers
  if (!person) return { ok: false, status: 401, error: 'not authenticated' }
  if (person.is_admin) return { ok: true }
  if (row.person_id !== person.id) return { ok: false, status: 403, error: 'not your entry' }
  const base = row.created_at || row.date
  if (!base) return { ok: true }
  const t = Date.parse(base.endsWith('Z') || base.includes('+') ? base : base + 'Z')
  if (Number.isNaN(t)) return { ok: true } // unparseable created_at: be permissive on owner's own row
  if (now - t > EDIT_WINDOW_MS) return { ok: false, status: 403, error: 'edit window (1 hour) has passed' }
  return { ok: true }
}

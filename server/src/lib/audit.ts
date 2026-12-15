import type { Db } from '../db/client.ts'

export function nowIso(): string {
  return new Date().toISOString().replace(/\.\d+Z$/, 'Z')
}

export function audit(db: Db, actor: string | null | undefined, action: string, detail?: string | null): void {
  db.prepare('INSERT INTO audit_log (at, actor, action, detail) VALUES (?, ?, ?, ?)')
    .run(nowIso(), actor ?? null, action, detail ?? null)
}

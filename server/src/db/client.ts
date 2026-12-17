import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CarRow, FillingRow, PersonRow, TokenRow, TripRow } from '../types.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))

export type Db = Database.Database

/** Open (or create) the SQLite DB, apply schema + idempotent seed. */
export function openDb(dbPath = ':memory:'): Db {
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf8')
  db.exec(schema) // idempotent: IF NOT EXISTS + INSERT OR IGNORE
  migrate(db)
  return db
}

/** Idempotent column migrations for existing databases (fresh DBs already have them). */
function migrate(db: Db): void {
  const cols = new Set((db.prepare(`PRAGMA table_info(reservations)`).all() as { name: string }[]).map((c) => c.name))
  if (!cols.has('start_time')) db.exec(`ALTER TABLE reservations ADD COLUMN start_time TEXT`)
  if (!cols.has('end_time')) db.exec(`ALTER TABLE reservations ADD COLUMN end_time TEXT`)
}

/* ---------------- queries: cars ---------------- */

export function listCars(db: Db): CarRow[] {
  return db.prepare('SELECT id, name, avg_l_100km FROM cars ORDER BY id').all() as CarRow[]
}

export function getCar(db: Db, id: number): CarRow | undefined {
  return db.prepare('SELECT id, name, avg_l_100km FROM cars WHERE id = ?').get(id) as CarRow | undefined
}

/* ---------------- queries: persons ---------------- */

export function listPersons(db: Db): PersonRow[] {
  return db.prepare('SELECT id, name, is_admin, email, username FROM persons ORDER BY id').all() as PersonRow[]
}

export function getPerson(db: Db, id: number): PersonRow | undefined {
  return db.prepare('SELECT * FROM persons WHERE id = ?').get(id) as PersonRow | undefined
}

export function getPersonByEmailOrUsername(db: Db, email?: string | null, username?: string | null): PersonRow | undefined {
  if (email) {
    const p = db.prepare('SELECT * FROM persons WHERE email = ?').get(String(email).toLowerCase()) as PersonRow | undefined
    if (p) return p
  }
  if (username) {
    const p = db.prepare('SELECT * FROM persons WHERE username = ? COLLATE NOCASE').get(username) as PersonRow | undefined
    if (p) return p
  }
  return undefined
}

export function createPerson(db: Db, name: string, email: string | null, username: string | null): PersonRow {
  const info = db.prepare('INSERT INTO persons (name, is_admin, email, username) VALUES (?, 0, ?, ?)')
    .run(name, email, username)
  return getPerson(db, Number(info.lastInsertRowid))!
}

export function setPersonIdentity(db: Db, id: number, email: string | null, username: string | null): void {
  db.prepare('UPDATE persons SET email = ?, username = ? WHERE id = ?')
    .run(email ? String(email).toLowerCase() : null, username, id)
}

export function setPersonAdmin(db: Db, id: number, isAdmin: boolean): void {
  db.prepare('UPDATE persons SET is_admin = ? WHERE id = ?').run(isAdmin ? 1 : 0, id)
}

/** Verwijder een gebruiker incl. al zijn data (tokens, ritten, tankputten, reserveringen). */
export function deletePerson(db: Db, id: number): void {
  db.transaction(() => {
    db.prepare('DELETE FROM user_tokens WHERE person_id = ?').run(id)
    db.prepare('DELETE FROM trips WHERE person_id = ?').run(id)
    db.prepare('DELETE FROM fillings WHERE person_id = ?').run(id)
    db.prepare('DELETE FROM reservations WHERE person_id = ?').run(id)
    db.prepare('DELETE FROM persons WHERE id = ?').run(id)
  })()
}

/* ---------------- queries: trips ---------------- */

export function listTrips(db: Db, opts: { personId?: number; carId?: number; limit?: number } = {}): TripRow[] {
  const { personId, carId, limit = 200 } = opts
  let sql = `
    SELECT t.*, p.name AS person_name, c.name AS car_name, c.avg_l_100km
    FROM trips t JOIN persons p ON p.id = t.person_id JOIN cars c ON c.id = t.car_id
  `
  const where: string[] = []
  const params: (number | string)[] = []
  if (personId) { where.push('t.person_id = ?'); params.push(personId) }
  if (carId) { where.push('t.car_id = ?'); params.push(carId) }
  if (where.length) sql += ' WHERE ' + where.join(' AND ')
  sql += ' ORDER BY t.date DESC, t.id DESC LIMIT ?'
  params.push(limit)
  return db.prepare(sql).all(...params) as TripRow[]
}

export function getTrip(db: Db, id: number): TripRow | undefined {
  return db.prepare('SELECT * FROM trips WHERE id = ?').get(id) as TripRow | undefined
}

export function insertTrip(
  db: Db,
  o: { personId: number; carId: number; date: string; km: number; l100kmOverride?: number | null },
): number {
  const info = db.prepare(
    'INSERT INTO trips (person_id, car_id, date, km, l_100km_override) VALUES (?, ?, ?, ?, ?)',
  ).run(o.personId, o.carId, o.date, o.km, o.l100kmOverride ?? null)
  return Number(info.lastInsertRowid)
}

export function updateTrip(db: Db, id: number, o: { carId: number; date: string; km: number; l100kmOverride: number | null }): void {
  db.prepare('UPDATE trips SET car_id = ?, date = ?, km = ?, l_100km_override = ? WHERE id = ?')
    .run(o.carId, o.date, o.km, o.l100kmOverride, id)
}

export function deleteTrip(db: Db, id: number): void {
  db.prepare('DELETE FROM trips WHERE id = ?').run(id)
}

/* ---------------- queries: fillings ---------------- */

export function listFillings(db: Db, opts: { personId?: number; carId?: number; limit?: number } = {}): FillingRow[] {
  const { personId, carId, limit = 200 } = opts
  let sql = `
    SELECT f.*, p.name AS person_name, c.name AS car_name
    FROM fillings f JOIN persons p ON p.id = f.person_id JOIN cars c ON c.id = f.car_id
  `
  const where: string[] = []
  const params: (number | string)[] = []
  if (personId) { where.push('f.person_id = ?'); params.push(personId) }
  if (carId) { where.push('f.car_id = ?'); params.push(carId) }
  if (where.length) sql += ' WHERE ' + where.join(' AND ')
  sql += ' ORDER BY f.date DESC, f.id DESC LIMIT ?'
  params.push(limit)
  return db.prepare(sql).all(...params) as FillingRow[]
}

export function getFilling(db: Db, id: number): FillingRow | undefined {
  return db.prepare('SELECT * FROM fillings WHERE id = ?').get(id) as FillingRow | undefined
}

export function insertFilling(db: Db, o: { personId: number; carId: number; date: string; liters: number }): number {
  const info = db.prepare('INSERT INTO fillings (person_id, car_id, date, liters) VALUES (?, ?, ?, ?)')
    .run(o.personId, o.carId, o.date, o.liters)
  return Number(info.lastInsertRowid)
}

export function updateFilling(db: Db, id: number, o: { carId: number; date: string; liters: number }): void {
  db.prepare('UPDATE fillings SET car_id = ?, date = ?, liters = ? WHERE id = ?').run(o.carId, o.date, o.liters, id)
}

export function deleteFilling(db: Db, id: number): void {
  db.prepare('DELETE FROM fillings WHERE id = ?').run(id)
}

/* ---------------- queries: reservations ---------------- */

export function listReservations(db: Db): unknown[] {
  return db.prepare(`
    SELECT r.*, p.name AS person_name, c.name AS car_name
    FROM reservations r JOIN persons p ON p.id = r.person_id JOIN cars c ON c.id = r.car_id
    ORDER BY r.date_start
  `).all()
}

export function getReservation(
  db: Db,
  id: number,
): { id: number; person_id: number; car_id: number; date_start: string; date_end: string; start_time: string | null; end_time: string | null; note: string | null } | undefined {
  return db
    .prepare('SELECT id, person_id, car_id, date_start, date_end, start_time, end_time, note FROM reservations WHERE id = ?')
    .get(id) as { id: number; person_id: number; car_id: number; date_start: string; date_end: string; start_time: string | null; end_time: string | null; note: string | null } | undefined
}

export function updateReservation(
  db: Db,
  id: number,
  o: { carId?: number; personId?: number; dateStart?: string; dateEnd?: string; startTime?: string | null; endTime?: string | null; note?: string | null },
): void {
  db.prepare(
    `UPDATE reservations SET
       car_id = COALESCE(?, car_id),
       person_id = COALESCE(?, person_id),
       date_start = COALESCE(?, date_start),
       date_end = COALESCE(?, date_end),
       start_time = CASE WHEN ? = 1 THEN ? ELSE start_time END,
       end_time = CASE WHEN ? = 1 THEN ? ELSE end_time END,
       note = CASE WHEN ? = 1 THEN ? ELSE note END
     WHERE id = ?`,
  ).run(
    o.carId ?? null,
    o.personId ?? null,
    o.dateStart ?? null,
    o.dateEnd ?? null,
    o.startTime !== undefined ? 1 : 0,
    o.startTime ?? null,
    o.endTime !== undefined ? 1 : 0,
    o.endTime ?? null,
    o.note !== undefined ? 1 : 0,
    o.note ?? null,
    id,
  )
}

export function deleteCar(db: Db, id: number): void {
  db.prepare('DELETE FROM cars WHERE id = ?').run(id)
}

export function insertReservation(
  db: Db,
  o: { carId: number; personId: number; dateStart: string; dateEnd: string; startTime?: string | null; endTime?: string | null; note: string | null },
): number {
  const info = db.prepare(
    'INSERT INTO reservations (car_id, person_id, date_start, date_end, start_time, end_time, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(o.carId, o.personId, o.dateStart, o.dateEnd, o.startTime ?? null, o.endTime ?? null, o.note)
  return Number(info.lastInsertRowid)
}

/** Overlap-detectie voor reserveringen. Regel (Kai, dec 2026): twee reserveringen
 *  van dezelfde auto op dezelfde dag mogen naast elkaar bestaan zodra hun tijden elkaar
 *  niet raken. Alleen als BEIDE bokingen urend gebonden zijn (start_time én end_time)
 *  tellen tijden voor de overlap; een reservering zonder tijd (hele dag) blokkeert
 *  de dag zoals eerder. */
export function findOverlappingReservation(
  db: Db,
  carId: number,
  start: string,
  end: string,
  startTime?: string | null,
  endTime?: string | null,
): { id: number } | undefined {
  const timed = !!startTime && !!endTime
  const rows = db
    .prepare('SELECT id, start_time, end_time FROM reservations WHERE car_id = ? AND date_start <= ? AND date_end >= ?')
    .all(carId, end, start) as { id: number; start_time: string | null; end_time: string | null }[]
  for (const r of rows) {
    if (!timed) return r // bestaande gedrag: zonder tijd = hele dag, blokkeert altijd
    const otherTimed = !!r.start_time && !!r.end_time
    if (!otherTimed) return r // bestaande reservering is hele-dag => conflict
    // Beide urend gebonden: alleen een conflict als de tijdvensters elkaar raken.
    const [sh, sm] = (startTime as string).split(':').map(Number)
    const [eh, em] = (endTime as string).split(':').map(Number)
    const [osh, osm] = r.start_time!.split(':').map(Number)
    const [oeh, oem] = r.end_time!.split(':').map(Number)
    const newS = sh * 60 + sm
    const newE = eh * 60 + em
    const oldS = osh * 60 + osm
    const oldE = oeh * 60 + oem
    if (newS < oldE && oldS < newE) return r
  }
  return undefined
}

export function deleteReservation(db: Db, id: number): void {
  db.prepare('DELETE FROM reservations WHERE id = ?').run(id)
}

/* ---------------- queries: audit ---------------- */

export function listAudit(db: Db, limit: number): unknown[] {
  return db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit)
}

/* ---------------- tokens ---------------- */

export function getTokenRow(db: Db, personId: number): TokenRow | undefined {
  return db.prepare('SELECT token FROM user_tokens WHERE person_id = ?').get(personId) as TokenRow | undefined
}

export function insertToken(db: Db, personId: number, token: string, createdAt: string): void {
  db.prepare('INSERT INTO user_tokens (person_id, token, created_at) VALUES (?, ?, ?)').run(personId, token, createdAt)
}

export function deleteTokensFor(db: Db, personId: number): void {
  db.prepare('DELETE FROM user_tokens WHERE person_id = ?').run(personId)
}

export function getPersonByToken(db: Db, token: string): PersonRow | undefined {
  return db.prepare(
    'SELECT p.* FROM user_tokens t JOIN persons p ON p.id = t.person_id WHERE t.token = ?',
  ).get(token) as PersonRow | undefined
}

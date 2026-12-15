import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Open (or create) the SQLite DB, apply schema + idempotent seed. */
export function openDb(dbPath = ':memory:') {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  const schema = readFileSync(join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  db.exec(schema); // idempotent: IF NOT EXISTS + INSERT OR IGNORE
  return db;
}

const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

/* ---------------- audit ---------------- */

export function audit(db, actor, action, detail) {
  db.prepare('INSERT INTO audit_log (at, actor, action, detail) VALUES (?, ?, ?, ?)')
    .run(nowIso(), actor ?? null, action, detail ?? null);
}

/* ---------------- saldo ---------------- */

/**
 * saldo_liters = SUM(fillings.liters) - SUM(trips.km/100 * effective_consumption)
 * effective_consumption = trip override when set, else car avg_l_100km.
 */
export function saldoForPerson(db, personId) {
  const filled = db.prepare(`
    SELECT COALESCE(SUM(liters), 0) AS s FROM fillings WHERE person_id = ?
  `).get(personId).s;
  const used = db.prepare(`
    SELECT COALESCE(SUM(t.km / 100.0 * COALESCE(t.l_100km_override, c.avg_l_100km)), 0) AS s
    FROM trips t JOIN cars c ON c.id = t.car_id
    WHERE t.person_id = ?
  `).get(personId).s;
  return round6(filled - used);
}

function round6(x) {
  return Math.round(x * 1e6) / 1e6;
}

/* ---------------- persons ---------------- */

export function getPersonByEmailOrUsername(db, email, username) {
  if (email) {
    const p = db.prepare('SELECT * FROM persons WHERE email = ?').get(String(email).toLowerCase());
    if (p) return p;
  }
  if (username) {
    const p = db.prepare('SELECT * FROM persons WHERE username = ? COLLATE NOCASE').get(username);
    if (p) return p;
  }
  return null;
}

export function findOrCreatePersonFromOidc(db, claims, adminGroup) {
  const email = claims.email ? String(claims.email).toLowerCase() : null;
  const username = claims.preferred_username ? String(claims.preferred_username) : null;
  let person = getPersonByEmailOrUsername(db, email, username);
  if (!person) {
    const name = claims.name || claims.preferred_username || email || 'unknown';
    const info = db.prepare('INSERT INTO persons (name, is_admin, email, username) VALUES (?, 0, ?, ?)')
      .run(name, email, username);
    person = db.prepare('SELECT * FROM persons WHERE id = ?').get(info.lastInsertRowid);
    audit(db, 'system', 'person.created', `auto-created from OIDC login: ${name}`);
  }
  // Admin claim from group: promote only (never demote via login).
  if (adminGroup && claims.groups) {
    const groups = Array.isArray(claims.groups) ? claims.groups : [claims.groups];
    if (groups.map(String).includes(adminGroup) && !person.is_admin) {
      db.prepare('UPDATE persons SET is_admin = 1 WHERE id = ?').run(person.id);
      audit(db, 'system', 'person.admin_promoted', `OIDC group claim ${adminGroup} for person ${person.id}`);
      person = db.prepare('SELECT * FROM persons WHERE id = ?').get(person.id);
    }
  }
  return person;
}

/* ---------------- tokens (QR) ---------------- */

export function newToken() {
  return randomBytes(24).toString('base64url');
}

export function ensureToken(db, personId) {
  const existing = db.prepare('SELECT token FROM user_tokens WHERE person_id = ?').get(personId);
  if (existing) return existing.token;
  const token = newToken();
  db.prepare('INSERT INTO user_tokens (person_id, token, created_at) VALUES (?, ?, ?)')
    .run(personId, token, nowIso());
  return token;
}

export function regenerateToken(db, personId, actor) {
  const token = newToken();
  db.prepare('DELETE FROM user_tokens WHERE person_id = ?').run(personId);
  db.prepare('INSERT INTO user_tokens (person_id, token, created_at) VALUES (?, ?, ?)')
    .run(personId, token, nowIso());
  audit(db, actor, 'token.regenerated', `person_id=${personId}`);
  return token;
}

export function personByToken(db, token) {
  const row = db.prepare(`
    SELECT p.* FROM user_tokens t JOIN persons p ON p.id = t.person_id WHERE t.token = ?
  `).get(token);
  return row || null;
}

/* ---------------- trips / fillings ---------------- */

export function listTrips(db, { personId, carId, limit = 200 } = {}) {
  let sql = `
    SELECT t.*, p.name AS person_name, c.name AS car_name, c.avg_l_100km
    FROM trips t JOIN persons p ON p.id = t.person_id JOIN cars c ON c.id = t.car_id
  `;
  const where = [];
  const params = [];
  if (personId) { where.push('t.person_id = ?'); params.push(personId); }
  if (carId) { where.push('t.car_id = ?'); params.push(carId); }
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY t.date DESC, t.id DESC LIMIT ?';
  params.push(limit);
  return db.prepare(sql).all(...params);
}

export function insertTrip(db, { personId, carId, date, km, l100kmOverride = null }) {
  const info = db.prepare(`
    INSERT INTO trips (person_id, car_id, date, km, l_100km_override) VALUES (?, ?, ?, ?, ?)
  `).run(personId, carId, date, km, l100kmOverride);
  return Number(info.lastInsertRowid);
}

export function listFillings(db, { personId, carId, limit = 200 } = {}) {
  let sql = `
    SELECT f.*, p.name AS person_name, c.name AS car_name
    FROM fillings f JOIN persons p ON p.id = f.person_id JOIN cars c ON c.id = f.car_id
  `;
  const where = [];
  const params = [];
  if (personId) { where.push('f.person_id = ?'); params.push(personId); }
  if (carId) { where.push('f.car_id = ?'); params.push(carId); }
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY f.date DESC, f.id DESC LIMIT ?';
  params.push(limit);
  return db.prepare(sql).all(...params);
}

export function insertFilling(db, { personId, carId, date, liters }) {
  const info = db.prepare(`
    INSERT INTO fillings (person_id, car_id, date, liters) VALUES (?, ?, ?, ?)
  `).run(personId, carId, date, liters);
  return Number(info.lastInsertRowid);
}

/* ---------------- ownership edit window ---------------- */

export const EDIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

/**
 * Returns { ok: true } or { ok: false, status, error }.
 * Owner may edit/delete own row while it is < 1 hour old (based on created_at,
 * falling back to the row date); admins may edit/delete anything.
 */
export function canEditOwnRow(db, row, person, now = Date.now()) {
  if (!person) return { ok: false, status: 401, error: 'not authenticated' };
  if (person.is_admin) return { ok: true };
  if (row.person_id !== person.id) return { ok: false, status: 403, error: 'not your entry' };
  const base = row.created_at || row.date;
  const t = Date.parse(base.endsWith('Z') || base.includes('+') ? base : base + 'Z');
  if (Number.isNaN(t)) return { ok: true }; // unparseable created_at: be permissive on owner's own row
  if (now - t > EDIT_WINDOW_MS) return { ok: false, status: 403, error: 'edit window (1 hour) has passed' };
  return { ok: true };
}
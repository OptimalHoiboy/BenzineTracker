// BenzineTracker API — Express + better-sqlite3.
// All routes under /api, JSON in/out. Auth via OIDC (prod) or DEV_MODE cookie.
import express from 'express';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import {
  openDb, audit, saldoForPerson, listTrips, insertTrip, listFillings, insertFilling,
  canEditOwnRow, ensureToken, regenerateToken, personByToken,
} from './db.js';
import { setupAuth, requireAuth, requireAdmin } from './auth.js';
import {
  badRequest, notFound, isoDate, posNumber, optPosNumber, posInt, requiredString,
} from './validate.js';

export async function createServer(dbPath = process.env.DB_PATH || 'data/benzine.db') {
  const db = openDb(dbPath);
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());

  // ---------- helpers ----------
  const personOf = (req) => req.person || null;

  // ---------- auth (MUST be mounted before any route reading req.person) ----------
  // setupAuth is async in production mode (dynamic import of express-openid-connect).
  await setupAuth(app, db);

  // ---------- me ----------
  app.get('/api/me', requireAuth, (req, res) => {
    const p = personOf(req);
    const cars = db.prepare('SELECT id, name, avg_l_100km FROM cars ORDER BY id').all();
    const recent = listTrips(db, { personId: p.id, limit: 20 });
    res.json({
      person: { id: p.id, name: p.name, is_admin: !!p.is_admin },
      saldo_liters: saldoForPerson(db, p.id),
      cars,
      recent_trips: recent,
    });
  });

  // ---------- trips ----------
  app.get('/api/trips', requireAuth, (req, res) => {
    const personId = req.query.person_id ? posInt(req.query.person_id, 'person_id') : undefined;
    const carId = req.query.car_id ? posInt(req.query.car_id, 'car_id') : undefined;
    const limit = req.query.limit ? Math.min(posInt(req.query.limit, 'limit'), 1000) : 200;
    res.json(listTrips(db, { personId, carId, limit }));
  });

  app.post('/api/trips', requireAuth, (req, res) => {
    const b = req.body || {};
    const personId = personOf(req).is_admin && b.person_id ? posInt(b.person_id, 'person_id') : personOf(req).id;
    const carId = posInt(b.car_id, 'car_id');
    const date = isoDate(b.date, 'date');
    const km = posNumber(b.km, 'km');
    const override = optPosNumber(b.l_100km_override, 'l_100km_override');
    const car = db.prepare('SELECT id FROM cars WHERE id = ?').get(carId);
    if (!car) throw badRequest('unknown car_id');
    const id = insertTrip(db, { personId, carId, date, km, l100kmOverride: override });
    audit(db, personOf(req).name, 'trip.create', `trip ${id}: person=${personId} car=${carId} km=${km}`);
    res.status(201).json({ id, saldo_liters: saldoForPerson(db, personId) });
  });

  const tripPerm = (req, row) => canEditOwnRow(db, row, personOf(req));

  app.patch('/api/trips/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM trips WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('trip not found');
    const perm = tripPerm(req, row);
    if (!perm.ok) return res.status(perm.status).json({ error: perm.error });
    const b = req.body || {};
    const km = b.km !== undefined ? posNumber(b.km, 'km') : row.km;
    const carId = b.car_id !== undefined ? posInt(b.car_id, 'car_id') : row.car_id;
    const date = b.date !== undefined ? isoDate(b.date, 'date') : row.date;
    const override = b.l_100km_override !== undefined ? optPosNumber(b.l_100km_override, 'l_100km_override') : row.l_100km_override;
    db.prepare('UPDATE trips SET car_id = ?, date = ?, km = ?, l_100km_override = ? WHERE id = ?')
      .run(carId, date, km, override, row.id);
    audit(db, personOf(req).name, 'trip.update', `trip ${row.id}`);
    res.json({ id: row.id, saldo_liters: saldoForPerson(db, row.person_id) });
  });

  app.delete('/api/trips/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM trips WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('trip not found');
    const perm = tripPerm(req, row);
    if (!perm.ok) return res.status(perm.status).json({ error: perm.error });
    db.prepare('DELETE FROM trips WHERE id = ?').run(row.id);
    audit(db, personOf(req).name, 'trip.delete', `trip ${row.id}`);
    res.json({ ok: true, saldo_liters: saldoForPerson(db, row.person_id) });
  });

  // ---------- fillings ----------
  app.get('/api/fillings', requireAuth, (req, res) => {
    const personId = req.query.person_id ? posInt(req.query.person_id, 'person_id') : undefined;
    const carId = req.query.car_id ? posInt(req.query.car_id, 'car_id') : undefined;
    const limit = req.query.limit ? Math.min(posInt(req.query.limit, 'limit'), 1000) : 200;
    res.json(listFillings(db, { personId, carId, limit }));
  });

  app.post('/api/fillings', requireAuth, (req, res) => {
    const b = req.body || {};
    const personId = personOf(req).is_admin && b.person_id ? posInt(b.person_id, 'person_id') : personOf(req).id;
    const carId = posInt(b.car_id, 'car_id');
    const date = isoDate(b.date, 'date');
    const liters = posNumber(b.liters, 'liters');
    if (!db.prepare('SELECT id FROM cars WHERE id = ?').get(carId)) throw badRequest('unknown car_id');
    const id = insertFilling(db, { personId, carId, date, liters });
    audit(db, personOf(req).name, 'filling.create', `filling ${id}: person=${personId} car=${carId} liters=${liters}`);
    res.status(201).json({ id, saldo_liters: saldoForPerson(db, personId) });
  });

  const fillingPerm = (req, row) => canEditOwnRow(db, row, personOf(req));

  app.patch('/api/fillings/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM fillings WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('filling not found');
    const perm = fillingPerm(req, row);
    if (!perm.ok) return res.status(perm.status).json({ error: perm.error });
    const b = req.body || {};
    const liters = b.liters !== undefined ? posNumber(b.liters, 'liters') : row.liters;
    const carId = b.car_id !== undefined ? posInt(b.car_id, 'car_id') : row.car_id;
    const date = b.date !== undefined ? isoDate(b.date, 'date') : row.date;
    db.prepare('UPDATE fillings SET car_id = ?, date = ?, liters = ? WHERE id = ?')
      .run(carId, date, liters, row.id);
    audit(db, personOf(req).name, 'filling.update', `filling ${row.id}`);
    res.json({ id: row.id, saldo_liters: saldoForPerson(db, row.person_id) });
  });

  app.delete('/api/fillings/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM fillings WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('filling not found');
    const perm = fillingPerm(req, row);
    if (!perm.ok) return res.status(perm.status).json({ error: perm.error });
    db.prepare('DELETE FROM fillings WHERE id = ?').run(row.id);
    audit(db, personOf(req).name, 'filling.delete', `filling ${row.id}`);
    res.json({ ok: true, saldo_liters: saldoForPerson(db, row.person_id) });
  });

  // ---------- cars ----------
  app.get('/api/cars', requireAuth, (req, res) => {
    res.json(db.prepare('SELECT id, name, avg_l_100km FROM cars ORDER BY id').all());
  });

  app.post('/api/cars', requireAuth, requireAdmin, (req, res) => {
    const name = requiredString(req.body?.name, 'name');
    const avg = posNumber(req.body?.avg_l_100km, 'avg_l_100km');
    const info = db.prepare('INSERT INTO cars (name, avg_l_100km) VALUES (?, ?)').run(name, avg);
    audit(db, personOf(req).name, 'car.create', `car ${info.lastInsertRowid}: ${name}`);
    res.status(201).json({ id: Number(info.lastInsertRowid), name, avg_l_100km: avg });
  });

  app.patch('/api/cars/:id', requireAuth, requireAdmin, (req, res) => {
    const row = db.prepare('SELECT * FROM cars WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('car not found');
    const name = req.body?.name !== undefined ? requiredString(req.body.name, 'name') : row.name;
    const avg = req.body?.avg_l_100km !== undefined ? posNumber(req.body.avg_l_100km, 'avg_l_100km') : row.avg_l_100km;
    db.prepare('UPDATE cars SET name = ?, avg_l_100km = ? WHERE id = ?').run(name, avg, row.id);
    audit(db, personOf(req).name, 'car.update', `car ${row.id}`);
    res.json({ id: row.id, name, avg_l_100km: avg });
  });

  // ---------- persons ----------
  app.get('/api/persons', requireAuth, (req, res) => {
    res.json(db.prepare('SELECT id, name, is_admin, email, username FROM persons ORDER BY id').all()
      .map((p) => ({ ...p, is_admin: !!p.is_admin })));
  });

  app.patch('/api/persons/:id', requireAuth, requireAdmin, (req, res) => {
    const row = db.prepare('SELECT * FROM persons WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('person not found');
    const is_admin = req.body?.is_admin !== undefined ? (req.body.is_admin ? 1 : 0) : row.is_admin;
    db.prepare('UPDATE persons SET is_admin = ? WHERE id = ?').run(is_admin, row.id);
    audit(db, personOf(req).name, 'person.admin', `person ${row.id} is_admin=${is_admin}`);
    res.json({ id: row.id, is_admin: !!is_admin });
  });

  // ---------- reservations ----------
  const MAX_AHEAD_MS = 1000 * 60 * 60 * 24 * 31 * 6; // ~6 months

  app.get('/api/reservations', requireAuth, (req, res) => {
    const rows = db.prepare(`
      SELECT r.*, p.name AS person_name, c.name AS car_name
      FROM reservations r JOIN persons p ON p.id = r.person_id JOIN cars c ON c.id = r.car_id
      ORDER BY r.date_start
    `).all();
    res.json(rows);
  });

  app.post('/api/reservations', requireAuth, (req, res) => {
    const b = req.body || {};
    const carId = posInt(b.car_id, 'car_id');
    const personId = personOf(req).is_admin && b.person_id ? posInt(b.person_id, 'person_id') : personOf(req).id;
    const start = isoDate(b.date_start, 'date_start');
    const end = isoDate(b.date_end, 'date_end');
    if (Date.parse(end) < Date.parse(start)) throw badRequest('date_end must be >= date_start');
    if (Date.parse(start) - Date.now() > MAX_AHEAD_MS) throw badRequest('max 6 months ahead');
    const overlap = db.prepare(`
      SELECT id FROM reservations WHERE car_id = ?
      AND date_start <= ? AND date_end >= ?
    `).all(carId, end, start);
    if (overlap.length) return res.status(409).json({ error: 'reservation overlaps an existing one for this car', conflicting_id: overlap[0].id });
    const note = typeof b.note === 'string' ? b.note.slice(0, 500) : null;
    const info = db.prepare('INSERT INTO reservations (car_id, person_id, date_start, date_end, note) VALUES (?, ?, ?, ?, ?)')
      .run(carId, personId, start, end, note);
    audit(db, personOf(req).name, 'reservation.create', `reservation ${info.lastInsertRowid}: car=${carId} ${start}..${end}`);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  app.delete('/api/reservations/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM reservations WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('reservation not found');
    if (!personOf(req).is_admin && row.person_id !== personOf(req).id) {
      return res.status(403).json({ error: 'not your reservation' });
    }
    db.prepare('DELETE FROM reservations WHERE id = ?').run(row.id);
    audit(db, personOf(req).name, 'reservation.delete', `reservation ${row.id}`);
    res.json({ ok: true });
  });

  // ---------- public QR-token endpoints (NO auth) ----------
  const qrView = (req, res) => {
    const person = personByToken(db, req.params.token);
    if (!person) throw notFound('invalid or revoked token');
    res.json({
      person_name: person.name,
      saldo_liters: saldoForPerson(db, person.id),
      cars: db.prepare('SELECT id, name, avg_l_100km FROM cars ORDER BY id').all(),
      trips_recent: listTrips(db, { personId: person.id, limit: 20 }),
    });
  };
  app.get('/api/qr/:token', qrView);

  const qrWrite = (req, res) => {
    const person = personByToken(db, req.params.token);
    if (!person) throw notFound('invalid or revoked token');
    const b = req.body || {};
    const carId = posInt(b.car_id, 'car_id');
    if (!db.prepare('SELECT id FROM cars WHERE id = ?').get(carId)) throw badRequest('unknown car_id');
    if (typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(b.date)) throw badRequest('date must be ISO');
    if (typeof b.km !== 'undefined' && b.km !== null && b.km !== '') {
      const km = posNumber(b.km, 'km');
      const override = optPosNumber(b.l_100km_override, 'l_100km_override');
      const id = insertTrip(db, { personId: person.id, carId, date: b.date.slice(0, 10), km, l100kmOverride: override });
      audit(db, person.name, 'qr.trip', `trip ${id}`);
      return res.status(201).json({ id, saldo_liters: saldoForPerson(db, person.id) });
    }
    if (typeof b.liters !== 'undefined' && b.liters !== null && b.liters !== '') {
      const liters = posNumber(b.liters, 'liters');
      const id = insertFilling(db, { personId: person.id, carId, date: b.date.slice(0, 10), liters });
      audit(db, person.name, 'qr.filling', `filling ${id}`);
      return res.status(201).json({ id, saldo_liters: saldoForPerson(db, person.id) });
    }
    throw badRequest('body must contain either km (trip) or liters (filling)');
  };
  app.post('/api/qr/:token/trips', qrWrite);
  app.post('/api/qr/:token/fillings', qrWrite);

  // ---------- admin ----------
  app.get('/api/admin/audit', requireAuth, requireAdmin, (req, res) => {
    const limit = req.query.limit ? Math.min(posInt(req.query.limit, 'limit'), 500) : 100;
    res.json(db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit));
  });

  app.post('/api/admin/persons/:id/token', requireAuth, requireAdmin, (req, res) => {
    const row = db.prepare('SELECT * FROM persons WHERE id = ?').get(posInt(req.params.id, 'id'));
    if (!row) throw notFound('person not found');
    const token = regenerateToken(db, row.id, personOf(req).name);
    res.json({ person_id: row.id, token, qr_url: `/qr/${token}` });
  });

  app.get('/api/admin/export', requireAuth, requireAdmin, (req, res) => {
    const fmt = (req.query.format || 'json').toLowerCase();
    const trips = listTrips(db, { limit: 100000 });
    const fillings = listFillings(db, { limit: 100000 });
    if (fmt === 'json') {
      res.type('application/json').json({ trips, fillings });
      return;
    }
    const csv = (rows, cols) => {
      const head = cols.join(',');
      const body = rows.map((r) => cols.map((c) => {
        const v = r[c];
        const s = v === null || v === undefined ? '' : String(v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',')).join('\n');
      return head + '\n' + body;
    };
    res.type('text/csv').send(
      csv(trips, ['id', 'person_id', 'person_name', 'car_id', 'car_name', 'date', 'km', 'l_100km_override', 'created_at'])
      + '\n\n'
      + csv(fillings, ['id', 'person_id', 'person_name', 'car_id', 'car_name', 'date', 'liters', 'created_at'])
    );
  });

  // ---------- static frontend (client/dist) + SPA fallback ----------
  const distDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
  if (existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (req, res) => {
      res.sendFile(join(distDir, 'index.html'));
    });
  }

  // ---------- health + error handler ----------
  app.get('/api/health', (req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.message || 'internal error' });
  });

  return { app, db };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { app, db } = await createServer();
  const port = Number(process.env.PORT || 3000);
  // setupAuth is async in production mode (dynamic import of express-openid-connect).
  // Await it BEFORE listening so the first request is never served unauthenticated.
  setupAuth(app, db).then(() => {
    app.listen(port, () => console.log(`BenzineTracker API on :${port}`));
  }).catch((e) => { console.error('auth setup failed:', e.message); process.exit(1); });
}
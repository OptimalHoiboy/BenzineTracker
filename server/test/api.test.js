import { test } from 'node:test';
import assert from 'node:assert';
import { createServer } from '../src/server.js';
import { saldoForPerson, canEditOwnRow, ensureToken, personByToken, regenerateToken } from '../src/db.js';

process.env.DEV_MODE = '1';

test('saldo: 100km at 5.5 l/100km + 10L filled = 4.5', () => {
  const { db } = createServer(':memory:');
  db.prepare('INSERT INTO trips (person_id, car_id, date, km) VALUES (1, 1, ?, 100)').run('2026-12-01');
  db.prepare('INSERT INTO fillings (person_id, car_id, date, liters) VALUES (1, 1, ?, 10)').run('2026-12-02');
  assert.strictEqual(Math.round(saldoForPerson(db, 1) * 100) / 100, 4.5);
  db.close();
});

test('saldo: per-trip override changes consumption', () => {
  const { db } = createServer(':memory:');
  db.prepare('INSERT INTO trips (person_id, car_id, date, km, l_100km_override) VALUES (1, 1, ?, 100, 8.0)').run('2026-12-01');
  assert.strictEqual(saldoForPerson(db, 1), -8);
  db.close();
});

test('edit window: owner within 1h ok, older 403, admin always ok', () => {
  const { db } = createServer(':memory:');
  const person = db.prepare('SELECT * FROM persons WHERE id = 2').get(); // non-admin
  const admin = db.prepare('SELECT * FROM persons WHERE id = 1').get();
  assert.ok(canEditOwnRow(db, { person_id: 2, created_at: new Date().toISOString() }, person).ok);
  assert.strictEqual(canEditOwnRow(db, { person_id: 2, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() }, person).status, 403);
  assert.ok(canEditOwnRow(db, { person_id: 2, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() }, admin).ok);
  db.close();
});

test('reservations: overlap detection query works', () => {
  const { db } = createServer(':memory:');
  db.prepare('INSERT INTO reservations (car_id, person_id, date_start, date_end, note) VALUES (1, 1, ?, ?, ?)').run('2026-12-10', '2026-12-20', 'x');
  const overlap = db.prepare('SELECT id FROM reservations WHERE car_id = 1 AND date_start <= ? AND date_end >= ?').all('2026-12-15', '2026-12-12');
  assert.strictEqual(overlap.length, 1);
  db.close();
});

test('QR tokens: valid resolves, invalid does not; regenerate invalidates old', () => {
  const { db } = createServer(':memory:');
  const t1 = ensureToken(db, 1);
  assert.ok(t1.length >= 16);
  assert.strictEqual(personByToken(db, t1).id, 1);
  assert.strictEqual(personByToken(db, 'bogus'), null);
  const t2 = regenerateToken(db, 1, 'tester');
  assert.notStrictEqual(t1, t2);
  assert.strictEqual(personByToken(db, t1), null, 'old token revoked');
  assert.strictEqual(personByToken(db, t2).id, 1);
  db.close();
});

test('HTTP end-to-end: health + dev login + trip CRUD + saldo', async () => {
  const { app, db } = createServer(':memory:');
  const { setupAuth } = await import('../src/auth.js');
  await setupAuth(app, db);
  const srv = app.listen(0);
  srv.keepAliveTimeout = 1;
  srv.headersTimeout = 2000;
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  let cookie = '';
  const j = async (path, opts = {}) => {
    const res = await fetch(base + path, {
      ...opts,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(opts.headers || {}) },
    });
    // Node fetch exposes multiple set-cookie via getSetCookie(); fall back to get().
    const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const sc of cookies) cookie = sc.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  assert.strictEqual((await j('/api/health')).body.ok, true);
  assert.strictEqual((await j('/api/me')).status, 401, 'unauthenticated -> 401');
  // dev login as person 1 (Kai, admin)
  const login = await j('/api/auth/dev/login', { method: 'POST', body: JSON.stringify({ person_id: 1 }) });
  assert.strictEqual(login.status, 200);
  const me = await j('/api/me');
  assert.strictEqual(me.body.person.name, 'Kai');
  assert.strictEqual(me.body.saldo_liters, 0);
  // create trip + filling
  const trip = await j('/api/trips', { method: 'POST', body: JSON.stringify({ car_id: 1, date: '2026-12-15', km: 100 }) });
  assert.strictEqual(trip.status, 201);
  assert.strictEqual(trip.body.saldo_liters, -5.5);
  const fill = await j('/api/fillings', { method: 'POST', body: JSON.stringify({ car_id: 1, date: '2026-12-15', liters: 10 }) });
  assert.strictEqual(fill.body.saldo_liters, 4.5);
  // validation rejects garbage
  assert.strictEqual((await j('/api/trips', { method: 'POST', body: JSON.stringify({ car_id: 999, date: '2026-12-15', km: 1 }) })).status, 400);
  assert.strictEqual((await j('/api/trips', { method: 'POST', body: JSON.stringify({ car_id: 1, date: 'not-a-date', km: 1 }) })).status, 400);
  srv.close();
  srv.closeIdleConnections?.();
  db.close();
});
import { test } from 'node:test'
import assert from 'node:assert'
import { createApp } from '../src/app.ts'
import { saldoForPerson, canEditOwnRow, ensureToken, personByToken, regenerateToken } from '../src/lib/index.ts'

process.env.DEV_MODE = '1'

// Test fixture: the schema no longer seeds persons (that caused duplicate
// OIDC users in production), so tests create their own rows. Person 1 = admin
// 'Kai', person 2 = regular user — the ids the tests below reference.
const inMemory = async () => {
  const created = await createApp(':memory:')
  created.db
    .prepare("INSERT INTO persons (id, name, is_admin) VALUES (1, 'Kai', 1), (2, 'Zusje', 0)")
    .run()
  created.db
    .prepare("INSERT INTO cars (id, name, avg_l_100km) VALUES (1, 'VW Polo 2013', 5.5), (2, 'Peugeot 208 2014', 5.0)")
    .run()
  return created
}

test('saldo: 100km at 5.5 l/100km + 10L filled = 4.5', async () => {
  const { db } = await inMemory()
  db.prepare('INSERT INTO trips (person_id, car_id, date, km) VALUES (1, 1, ?, 100)').run('2026-12-15')
  db.prepare('INSERT INTO fillings (person_id, car_id, date, liters) VALUES (1, 1, ?, 10)').run('2026-12-15')
  assert.strictEqual(Math.round(saldoForPerson(db, 1) * 100) / 100, 4.5)
  db.close()
})

test('saldo: per-trip override changes consumption', async () => {
  const { db } = await inMemory()
  db.prepare('INSERT INTO trips (person_id, car_id, date, km, l_100km_override) VALUES (1, 1, ?, 100, 8.0)').run('2026-12-15')
  assert.strictEqual(saldoForPerson(db, 1), -8)
  db.close()
})

test('edit window: owner within 1h ok, older 403, admin always ok', async () => {
  const { db } = await inMemory()
  const person = db.prepare('SELECT * FROM persons WHERE id = 2').get() as { id: number }
  const admin = db.prepare('SELECT * FROM persons WHERE id = 1').get() as { id: number }
  assert.ok(canEditOwnRow(db, { person_id: 2, created_at: new Date().toISOString() }, person as never).ok)
  assert.strictEqual(
    canEditOwnRow(db, { person_id: 2, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() }, person as never).status,
    403,
  )
  assert.ok(canEditOwnRow(db, { person_id: 2, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() }, admin as never).ok)
  db.close()
})

test('reservations: overlap detection query works', async () => {
  const { db } = await inMemory()
  db.prepare('INSERT INTO reservations (car_id, person_id, date_start, date_end, note) VALUES (1, 1, ?, ?, ?)')
    .run('2026-12-10', '2026-12-20', 'x')
  const overlap = db.prepare('SELECT id FROM reservations WHERE car_id = 1 AND date_start <= ? AND date_end >= ?')
    .all('2026-12-15', '2026-12-12')
  assert.strictEqual(overlap.length, 1)
  db.close()
})

test('reservations: hourly same-day booking roundtrip + time validation', async () => {
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  // Log in as admin (dev mode seeds Kai as admin, person 1)
  const login = await fetch(`${base}/api/auth/dev/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ person_id: 1 }),
  })
  const cookie = (login.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ')
  const hdr = { 'content-type': 'application/json', cookie }
  const day = new Date(Date.now() + 86400e3).toISOString().slice(0, 10)
  // Hourly booking ok
  const ok = await fetch(`${base}/api/reservations`, { method: 'POST', headers: hdr, body: JSON.stringify({ car_id: 1, date_start: day, date_end: day, start_time: '18:00', end_time: '22:00', note: 'avond' }) })
  assert.strictEqual(ok.status, 201)
  const list = (await (await fetch(`${base}/api/reservations`, { headers: hdr })).json()) as { start_time: string | null }[]
  assert.strictEqual(list[0].start_time, '18:00')
  // Invalid time rejected
  const bad = await fetch(`${base}/api/reservations`, { method: 'POST', headers: hdr, body: JSON.stringify({ car_id: 1, date_start: day, date_end: day, start_time: '25:99' }) })
  assert.strictEqual(bad.status, 400)
  // Cross-day with time rejected
  const cross = await fetch(`${base}/api/reservations`, { method: 'POST', headers: hdr, body: JSON.stringify({ car_id: 2, date_start: day, date_end: new Date(Date.now() + 2 * 86400e3).toISOString().slice(0, 10), start_time: '10:00' }) })
  assert.strictEqual(cross.status, 400)
  srv.close()
  db.close()
})

test('reservations: same-day bookings allowed when times do not overlap', async () => {
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  const login = await fetch(`${base}/api/auth/dev/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ person_id: 1 }),
  })
  const cookie = (login.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ')
  const hdr = { 'content-type': 'application/json', cookie }
  const day = new Date(Date.now() + 86400e3).toISOString().slice(0, 10)
  const post = (body: object) => fetch(`${base}/api/reservations`, { method: 'POST', headers: hdr, body: JSON.stringify(body) })
  // Eerste boeking: ochtend 9:00-12:00
  const first = await post({ car_id: 1, date_start: day, date_end: day, start_time: '09:00', end_time: '12:00', note: 'ochtend' })
  assert.strictEqual(first.status, 201)
  // Zelfde dag, andere auto: mag altijd
  const otherCar = await post({ car_id: 2, date_start: day, date_end: day, start_time: '10:00', end_time: '11:00' })
  assert.strictEqual(otherCar.status, 201)
  // Zelfde dag, zelfde auto, NIET-overlappende tijd (13:00-15:00): moet nu worden toegestaan
  const disjoint = await post({ car_id: 1, date_start: day, date_end: day, start_time: '13:00', end_time: '15:00', note: 'middag' })
  assert.strictEqual(disjoint.status, 201)
  // Zelfde dag, zelfde auto, OVERLAPPENDE tijd (11:00-13:30 raakt beide): 409
  const clash = await post({ car_id: 1, date_start: day, date_end: day, start_time: '11:00', end_time: '13:30' })
  assert.strictEqual(clash.status, 409)
  // Hele-dag boeking (geen tijd) op dezelfde dag: conflict zoals eerder (409)
  const allDay = await post({ car_id: 1, date_start: day, date_end: day })
  assert.strictEqual(allDay.status, 409)
  srv.close()
  db.close()
})

test('QR tokens: valid resolves, invalid does not; regenerate invalidates old', async () => {
  const { db } = await inMemory()
  const t1 = ensureToken(db, 1)
  assert.ok(t1.length >= 16)
  assert.strictEqual(personByToken(db, t1)?.id, 1)
  assert.strictEqual(personByToken(db, 'bogus'), null)
  const t2 = regenerateToken(db, 1, 'tester')
  assert.notStrictEqual(t1, t2)
  assert.strictEqual(personByToken(db, t1), null, 'old token revoked')
  assert.strictEqual(personByToken(db, t2)?.id, 1)
  db.close()
})

test('HTTP end-to-end: health + dev login + trip CRUD + saldo', async () => {
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  let cookie = ''
  const j = async (path: string, opts: { method?: string; body?: unknown } = {}) => {
    const res = await fetch(base + path, {
      ...opts,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
    const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
    for (const c of cookies) cookie = c.split(';')[0]
    return { status: res.status, body: await res.json().catch(() => null) as Record<string, unknown> | null }
  }
  assert.strictEqual((await j('/api/health')).body?.ok, true)
  assert.strictEqual((await j('/api/me')).status, 401, 'unauthenticated -> 401')
  const login = await j('/api/auth/dev/login', { method: 'POST', body: { person_id: 1 } })
  assert.strictEqual(login.status, 200)
  const me = await j('/api/me')
  assert.strictEqual((me.body?.person as { name: string } | undefined)?.name, 'Kai')
  assert.strictEqual(me.body?.saldo_liters, 0)
  const trip = await j('/api/trips', { method: 'POST', body: { car_id: 1, date: '2026-12-15', km: 100 } })
  assert.strictEqual(trip.status, 201)
  assert.strictEqual(trip.body?.saldo_liters, -5.5)
  const fill = await j('/api/fillings', { method: 'POST', body: { car_id: 1, date: '2026-12-15', liters: 10 } })
  assert.strictEqual(fill.body?.saldo_liters, 4.5)
  assert.strictEqual((await j('/api/trips', { method: 'POST', body: { car_id: 999, date: '2026-12-15', km: 1 } })).status, 400)
  assert.strictEqual((await j('/api/trips', { method: 'POST', body: { car_id: 1, date: 'not-a-date', km: 1 } })).status, 400)
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
})

test('admin: user verwijderen — data gaat mee, jezelf niet', async () => {
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  let cookie = ''
  const j = async (path: string, opts: { method?: string; body?: unknown } = {}) => {
    const res = await fetch(base + path, {
      ...opts,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
    const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
    for (const c of cookies) cookie = c.split(';')[0]
    return { status: res.status, body: await res.json().catch(() => null) as Record<string, unknown> | null }
  }
  // Admin login (Kai, person 1)
  await j('/api/auth/dev/login', { method: 'POST', body: { person_id: 1 } })
  // Extra user met data aanmaken
  db.prepare("INSERT OR REPLACE INTO persons (id, name, is_admin) VALUES (50, 'Testgebruiker', 0)").run()
  const pid = 50
  db.prepare('INSERT INTO trips (person_id, car_id, date, km) VALUES (?, 1, ?, 10)').run(pid, '2026-12-15')
  db.prepare('INSERT INTO reservations (car_id, person_id, date_start, date_end) VALUES (1, ?, ?, ?)').run(pid, '2026-12-15', '2026-12-15')
  // Delete own user -> geweerd
  assert.strictEqual((await j('/api/admin/persons/1', { method: 'DELETE' })).status, 404)
  // Delete overige user -> ok, data weg
  assert.strictEqual((await j(`/api/admin/persons/${pid}`, { method: 'DELETE' })).status, 200)
  assert.strictEqual((db.prepare('SELECT COUNT(*) c FROM trips WHERE person_id = ?').get(pid) as { c: number }).c, 0)
  assert.strictEqual((db.prepare('SELECT COUNT(*) c FROM reservations WHERE person_id = ?').get(pid) as { c: number }).c, 0)
  assert.strictEqual((db.prepare('SELECT COUNT(*) c FROM persons WHERE id = ?').get(pid) as { c: number }).c, 0)
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
})

import { test } from 'node:test'
import assert from 'node:assert'
import { createApp } from '../src/app.ts'
import { saldoForPerson, canEditOwnRow, ensureToken, personByToken, regenerateToken } from '../src/lib/index.ts'

// Test fixture: the schema no longer seeds persons (that caused duplicate
// OIDC users in production), so tests create their own rows. Person 1 = admin
// 'Kai', person 2 = regular user — the ids the tests below reference.
const inMemory = async () => {
  process.env.DEV_MODE = '1' // dev-login routes needed for test logins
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

// ---------------------------------------------------------------------------
// Security tests (added dec 2026)
// ---------------------------------------------------------------------------

test('security: production app refuses to start with DEV_MODE=1 + NODE_ENV=production', async () => {
  process.env.DEV_MODE = '1'
  process.env.NODE_ENV = 'production'
  // createApp should throw because dev auth + production is refused.
  await assert.rejects(() => createApp(':memory:'), /REFUSING TO START/)
  delete process.env.NODE_ENV
  delete process.env.DEV_MODE
})

test('security: production app without DEV_MODE refuses to start without OIDC credentials', async () => {
  delete process.env.DEV_MODE
  delete process.env.AUTHENTIK_CLIENT_ID
  delete process.env.AUTHENTIK_CLIENT_SECRET
  delete process.env.SESSION_SECRET
  // setupAuth throws when OIDC credentials are missing and dev mode is off.
  await assert.rejects(() => createApp(':memory:'), /AUTHENTIK_CLIENT_ID/)
})

test('security: unknown /api/* returns JSON 404, not HTML', async () => {
  process.env.DEV_MODE = '1'
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  const res = await fetch(`${base}/api/doesnotexist`)
  assert.strictEqual(res.status, 404)
  const ct = res.headers.get('content-type') ?? ''
  assert.ok(ct.includes('application/json'), `expected JSON content-type, got ${ct}`)
  const body = await res.json() as Record<string, unknown>
  assert.ok(body.error)
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
  delete process.env.DEV_MODE
  delete process.env.AUTHENTIK_ISSUER
})

test('security: CSP header is present and does not duplicate proxy headers', async () => {
  process.env.DEV_MODE = '1'
  process.env.AUTHENTIK_ISSUER = 'https://idp.example.test' // generic, env-driven (no real IdP in repo)
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  const res = await fetch(`${base}/api/health`)
  const csp = res.headers.get('content-security-policy')
  assert.ok(csp, 'CSP header must be present')
  assert.ok(csp!.includes("default-src 'self'"))
  assert.ok(csp!.includes("script-src 'self'"))
  assert.ok(csp!.includes(`form-action 'self' ${process.env.AUTHENTIK_ISSUER}`))
  assert.ok(csp!.includes("object-src 'none'"))
  // Permissions-Policy must be present.
  const pp = res.headers.get('permissions-policy')
  assert.ok(pp, 'Permissions-Policy header must be present')
  assert.ok(pp!.includes('camera=()'))
  assert.ok(pp!.includes('microphone=()'))
  assert.ok(pp!.includes('geolocation=()'))
  // Proxy-set headers must NOT be duplicated by the app.
  assert.strictEqual(res.headers.get('x-content-type-options'), null, 'nosniff should not be set by app (proxy sets it)')
  assert.strictEqual(res.headers.get('x-frame-options'), null, 'X-Frame-Options should not be set by app (proxy sets it)')
  assert.strictEqual(res.headers.get('strict-transport-security'), null, 'HSTS should not be set by app (proxy sets it)')
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
  delete process.env.DEV_MODE
})

test('security: normal user cannot reach /api/admin/* or another person\'s data', async () => {
  process.env.DEV_MODE = '1'
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  // Log in as regular user (person 2, not admin).
  const login = await fetch(`${base}/api/auth/dev/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ person_id: 2 }),
  })
  const cookie = (login.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ')
  const hdr = { 'content-type': 'application/json', cookie }
  // Admin routes must be 403.
  for (const path of ['/api/admin/audit', '/api/admin/export', '/api/admin/persons/1/token']) {
    const res = await fetch(base + path, { headers: hdr })
    assert.strictEqual(res.status, 403, `${path} should be 403 for non-admin`)
  }
  // Admin DELETE must be 403.
  const delRes = await fetch(`${base}/api/admin/persons/1`, { method: 'DELETE', headers: hdr })
  assert.strictEqual(delRes.status, 403)
  // Regular user cannot read another person's trips via ?person_id= (should get own only or 403).
  // The API returns all trips when no person_id filter is given — that is by design (shared car app).
  // But a user cannot PATCH/DELETE another person's trip (edit-window enforces ownership).
  db.prepare('INSERT INTO trips (person_id, car_id, date, km) VALUES (1, 1, ?, 50)').run('2026-12-15')
  const tripId = (db.prepare('SELECT id FROM trips WHERE person_id = 1 ORDER BY id DESC').get() as { id: number }).id
  const patchRes = await fetch(`${base}/api/trips/${tripId}`, {
    method: 'PATCH', headers: hdr, body: JSON.stringify({ km: 999 }),
  })
  assert.strictEqual(patchRes.status, 403, 'user cannot edit another person\'s trip')

  // Fillings: owner can edit own filling within the 1-hour window (same rules as trips).
  db.prepare('INSERT INTO fillings (person_id, car_id, date, liters) VALUES (2, 1, ?, 20)').run('2026-12-18')
  const fillingId = (db.prepare('SELECT id FROM fillings WHERE person_id = 2 ORDER BY id DESC').get() as { id: number }).id
  const fillPatch = await fetch(base + '/api/fillings/' + fillingId, {
    method: 'PATCH', headers: hdr, body: JSON.stringify({ liters: 42.5 }),
  })
  assert.strictEqual(fillPatch.status, 200, 'owner can edit own filling within window')
  assert.strictEqual((db.prepare('SELECT liters FROM fillings WHERE id = ?').get(fillingId) as { liters: number }).liters, 42.5)
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
  delete process.env.DEV_MODE
})

test('security: QR token rate limiting returns 429 after limit', async () => {
  process.env.DEV_MODE = '1'
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  // Hit the same /api/qr/<token> path more than the rate limit (30/min).
  let lastStatus = 0
  for (let i = 0; i < 35; i++) {
    const res = await fetch(`${base}/api/qr/bogus-fixed-token`)
    lastStatus = res.status
  }
  assert.strictEqual(lastStatus, 429, 'should be rate-limited after 30 requests to the same path')
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
  delete process.env.DEV_MODE
})

test('security: /assets/ and /.well-known/ unknown paths return 404, not SPA HTML', async () => {
  process.env.DEV_MODE = '1'
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  for (const path of ['/assets/nonexistent.js', '/.well-known/nonexistent']) {
    const res = await fetch(base + path)
    assert.strictEqual(res.status, 404, `${path} should be 404`)
    const ct = res.headers.get('content-type') ?? ''
    assert.ok(ct.includes('application/json'), `${path} should return JSON, got ${ct}`)
  }
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
  delete process.env.DEV_MODE
})

test('timezone: /index.html is served with the app-timezone meta tag', async () => {
  process.env.DEV_MODE = '1'
  process.env.APP_TIMEZONE = 'Europe/Amsterdam'
  const { app, db } = await inMemory()
  const srv = app.listen(0)
  srv.keepAliveTimeout = 1
  srv.headersTimeout = 2000
  await new Promise((r) => srv.once('listening', r))
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
  for (const p of ['/index.html', '/']) {
    const res = await fetch(base + p)
    assert.strictEqual(res.status, 200, `${p} should be 200`)
    const html = await res.text()
    assert.ok(html.includes('<meta name="app-timezone" content="Europe/Amsterdam">'), `${p}: meta tag must carry the configured timezone`)
  }
  srv.close()
  srv.closeIdleConnections?.()
  db.close()
  delete process.env.DEV_MODE
  delete process.env.APP_TIMEZONE
})

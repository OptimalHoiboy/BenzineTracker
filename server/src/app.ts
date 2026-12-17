// Express app factory: builds the app with auth + all route modules mounted.
import express from 'express'
import cookieParser from 'cookie-parser'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDb, type Db } from './db/client.ts'
import { setupAuth } from './plugins/auth.ts'
import { config } from './config.ts'
import { registerMe } from './routes/me.ts'
import { registerTrips } from './routes/trips.ts'
import { registerFillings } from './routes/fillings.ts'
import { registerReservations } from './routes/reservations.ts'
import { registerCars } from './routes/cars.ts'
import { registerPersons } from './routes/persons.ts'
import { registerAdmin } from './routes/admin.ts'
import { registerQr } from './routes/qr.ts'
import { registerDevLogin } from './routes/dev-login.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))

export interface Created {
  app: express.Express
  db: Db
}

export async function createApp(dbPath?: string): Promise<Created> {
  const db = openDb(dbPath ?? config.dbPath)
  const app = express()
  app.use(express.json({ limit: '256kb' }))
  app.use(cookieParser())

  // Public auth config so the frontend knows which logout flow to use.
  // Registered BEFORE setupAuth: the OIDC middleware is dual-mounted and must
  // not run (twice) on this path — a responding route short-circuits it.
  app.get('/api/auth/config', (_req, res) => {
    res.json({ dev: config.devMode })
  })

  // Auth middleware MUST be mounted before any route reading req.person.
  await setupAuth(app, db)

  // Domain routes
  registerMe(app, db)
  registerTrips(app, db)
  registerFillings(app, db)
  registerReservations(app, db)
  registerCars(app, db)
  registerPersons(app, db)
  registerAdmin(app, db)
  registerQr(app, db)
  if (config.devMode) registerDevLogin(app, db)

  // Static frontend (client built to ../../client/dist at repo root) + SPA fallback
  const distDir = join(__dirname, '..', '..', 'dist')
  if (existsSync(distDir)) {
    app.use(express.static(distDir))
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(join(distDir, 'index.html'))
    })
  }

  // Health + error handler
  app.get('/api/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }))
  app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err.status || 500
    if (status >= 500) console.error(err)
    res.status(status).json({ error: err.message || 'internal error' })
  })

  return { app, db }
}

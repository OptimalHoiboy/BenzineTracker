// Express app factory: builds the app with auth + all route modules mounted.
import express, { type Request, type Response } from 'express'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { existsSync, readFileSync } from 'node:fs'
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

/** True when DEV_MODE is on AND we are not in production. Dev-login routes
 *  are NEVER mounted in production, even if DEV_MODE is set by accident. */
export function devAuthAllowed(): boolean {
  return config.devMode && process.env.NODE_ENV !== 'production'
}

export async function createApp(dbPath?: string): Promise<Created> {
  // Safety belt: dev auth + production must never coexist.
  if (config.devMode && process.env.NODE_ENV === 'production') {
    throw new Error('REFUSING TO START: DEV_MODE is on while NODE_ENV=production. Unset DEV_MODE for production.')
  }

  const db = openDb(dbPath ?? config.dbPath)
  const app = express()

  // Security headers. The reverse proxy (NPMplus) already sets nosniff,
  // Referrer-Policy and X-Frame-Options, and will set HSTS — so disable the
  // helmet defaults that would duplicate those.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"], // Radix injects inline <style>
          'font-src': ["'self'"],
          'img-src': ["'self'", 'data:'],
          'connect-src': ["'self'"],
          'frame-ancestors': ["'self'"],
          'form-action': ["'self'", config.formActionOrigin || "'none'"], // OIDC form_post (env-configured)
          'base-uri': ["'self'"],
          'object-src': ["'none'"],
        },
      },
      // Proxy sets these; don't duplicate.
      xContentTypeOptions: false,
      referrerPolicy: false,
      xFrameOptions: false,
      hsts: false, // proxy handles HSTS
      // Permissions-Policy: app doesn't use camera/mic/geolocation.
      // helmet doesn't set this header, so we add it manually.
    }),
  )
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    next()
  })

  app.use(express.json({ limit: '256kb' }))
  app.use(cookieParser())

  // Public auth config so the frontend knows which logout flow to use.
  // Registered BEFORE setupAuth: a responding route short-circuits the OIDC
  // middleware, so this path never reaches the auth() instance.
  app.get('/api/auth/config', (_req, res) => {
    res.json({ dev: config.devMode })
  })

  // Dev-login routes: ONLY when dev auth is explicitly on AND we are not in
  // production. Never based on a runtime flag inside a handler.
  if (devAuthAllowed()) registerDevLogin(app, db)

  // Health check — public, before auth.
  app.get('/api/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }))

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

  // Static frontend (client built to ../../client/dist at repo root) + SPA fallback.
  // /assets/* and /.well-known/* must 404 on missing files, NOT fall through to
  // the SPA's index.html with a 200.
  const distDir = join(__dirname, '..', '..', 'dist')
  if (existsSync(distDir)) {
    // Serve index.html WITH the timezone meta tag injected (for both "/" and
    // "/index.html"). Registered BEFORE express.static so the injected file
    // wins over the raw dist copy; hashed assets still come from static.
    const sendIndex = (_req: Request, res: Response) => {
      const distIndex = join(distDir, 'index.html')
      if (!existsSync(distIndex)) return res.status(404).json({ error: 'not found' })
      res.type('html').send(readFileSync(distIndex, 'utf8').replace('<head>', `<head>\n    <meta name="app-timezone" content="${config.tz}">`))
    }
    app.get(['/index.html', '/'], sendIndex)
    app.use(express.static(distDir))
    // Real 404 for unknown asset / well-known paths (before the SPA fallback).
    app.use(['/assets', '/.well-known'], (_req, res) => {
      res.status(404).json({ error: 'not found' })
    })
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(join(distDir, 'index.html'))
    })
  }

  // JSON 404 for unknown /api/* paths (instead of Express's HTML 404).
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not found' })
  })

  // Final error handler: log the full error server-side, send a generic
  // message in production; keep the real message outside production.
  app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err.status || 500
    console.error(err)
    const isProduction = process.env.NODE_ENV === 'production'
    res.status(status).json({ error: isProduction && status >= 500 ? 'internal error' : err.message || 'internal error' })
  })

  return { app, db }
}

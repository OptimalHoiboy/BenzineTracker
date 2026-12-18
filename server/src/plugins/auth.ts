// Auth plugin: sets req.person on every request.
// DEV_MODE=1  -> cookie login (routes registered in routes/dev-login.ts)
// production  -> OIDC via Authentik (express-openid-connect, dynamic import: CJS pkg)
import type { Express, Request, NextFunction, Response } from 'express'
import type { Db } from '../db/client.ts'
import { findOrCreatePersonFromOidc } from '../lib/persons.ts'
import { config } from '../config.ts'
import type { PersonRow } from '../types.ts'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      person?: PersonRow | null
    }
  }
}

export const DEV_COOKIE = 'bt_dev_person'

export async function setupAuth(app: Express, db: Db): Promise<void> {
  app.set('trust proxy', 1) // behind a reverse proxy

  if (config.devMode) {
    app.use((req: Request, _res: Response, next: NextFunction) => {
      const id = Number(req.cookies?.[DEV_COOKIE])
      req.person = Number.isInteger(id)
        ? (db.prepare('SELECT * FROM persons WHERE id = ?').get(id) as PersonRow | undefined) ?? null
        : null
      next()
    })
    return
  }

  // Production: OIDC via Authentik.
  const { auth } = (await import('express-openid-connect')) as {
    auth: (opts: Record<string, unknown>) => (req: Request, res: Response, next: NextFunction) => void
  }
  if (!config.clientId || !config.clientSecret || !config.sessionSecret) {
    throw new Error(
      'AUTHENTIK_CLIENT_ID, AUTHENTIK_CLIENT_SECRET and SESSION_SECRET are required ' +
      '(or set DEV_MODE=1 for local development)',
    )
  }

  // App-external base URL (where browsers reach us), e.g. https://benzine.example.com.
  // express-openid-connect mounts /login /logout /callback under this base;
  // the OIDC redirect URI must match exactly: ${APP_BASE_URL}/callback
  const appBase = process.env.APP_BASE_URL || ''
  // ONE auth() instance, mounted ONCE at /api/auth. In Express 5 a request to
  // /api/auth/* passes through BOTH a path-mounted and a root-mounted
  // middleware; express-openid-connect's appSession guard then throws
  // 'req[appSession] is already set' on the second run. Mounting only once
  // avoids the double-run entirely.
  //
  // IMPORTANT: baseURL stays exactly APP_BASE_URL (no /api/auth suffix) —
  // that is the redirect URI registered in Authentik (${APP_BASE_URL}/callback).
  // Changing it causes a Redirect URI Error from Authentik.
  const authMiddleware = auth({
    authRequired: false, // API returns 401 JSON; frontend shows its Login view
    issuerBaseURL: config.authentikIssuer,
    clientID: config.clientId,
    clientSecret: config.clientSecret,
    secret: config.sessionSecret,
    baseURL: appBase || undefined,
    // callback MUST stay '/callback': the redirect URI registered in Authentik
    // is exactly ${APP_BASE_URL}/callback (root). Mounting the middleware at
    // /api/auth means the library would otherwise expect /api/auth/callback.
    routes: { callback: '/callback', postLogoutRedirect: appBase ? appBase + '/' : '/' },
    idpLogout: true, // RP-initiated logout: /logout also ends the Authentik SSO session
    authorizationParams: { scope: 'openid profile email groups' },
  })
  // Mount the OIDC middleware at the ROOT: its routes are /login, /logout and
  // /callback, and the redirect URI registered in Authentik is ${APP_BASE_URL}/callback.
  // Earlier commits mounted it at /api/auth and moved baseURL, which broke the
  // redirect URI (Authentik 'Redirect URI Error', then 'Cannot POST /callback').
  // The old 'req[appSession] is already set' crash came from DUAL mounting
  // (path + root); with a single root mount that cannot happen.
  app.use(authMiddleware)

  // Alias: the frontend (and any bookmarked /api/auth/* URLs) expects the OIDC
  // routes under /api/auth. These are pure path rewrites into the single root
  // mount above — no second auth() instance, so the appSession guard never
  // double-runs. Registered BEFORE the rewrite so /api/auth/config still wins.
  const oidcAlias = (req: Request, _res: Response, next: NextFunction) => {
    const sub = req.path.replace(/^\/api\/auth/, '') || '/'
    if (sub === '/login' || sub === '/logout' || sub === '/callback') {
      req.url = sub + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '')
    }
    next()
  }
  app.use(oidcAlias)

  app.use((req: Request, _res: Response, next: NextFunction) => {
    const oidc = (req as Request & { oidc?: { isAuthenticated(): boolean; user?: Record<string, unknown> } }).oidc
    if (oidc && oidc.isAuthenticated()) {
      req.person = findOrCreatePersonFromOidc(db, oidc.user ?? {}, config.adminGroup)
    }
    next()
  })
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.person) {
    res.status(401).json({ error: 'not authenticated' })
    return
  }
  next()
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.person) {
    res.status(401).json({ error: 'not authenticated' })
    return
  }
  if (!req.person.is_admin) {
    res.status(403).json({ error: 'admin only' })
    return
  }
  next()
}

// Auth: Authentik OIDC (production) or DEV_MODE cookie login (local development).
// Sets req.person (row from persons table) on every request when authenticated.
import { findOrCreatePersonFromOidc } from './db.js';

export const DEV_COOKIE = 'bt_dev_person';

function publicPerson(p) {
  return { id: p.id, name: p.name, is_admin: !!p.is_admin };
}

/**
 * Mount auth middleware + login/logout routes on the app.
 * In DEV_MODE (=1/true) no OIDC is required: login happens via
 * POST /api/auth/dev/login {person_id} using a cookie.
 */
export async function setupAuth(app, db) {
  const devMode = ['1', 'true', 'yes'].includes(
    String(process.env.DEV_MODE || '').toLowerCase()
  );
  app.set('trust proxy', 1); // behind reverse proxy (benzine.kaisystems.nl)

  if (devMode) {
    app.get('/api/auth/dev/persons', (req, res) => {
      res.json(db.prepare('SELECT id, name, is_admin FROM persons ORDER BY id').all()
        .map((p) => ({ ...p, is_admin: !!p.is_admin })));
    });

    app.post('/api/auth/dev/login', (req, res) => {
      const id = Number(req.body?.person_id);
      const person = Number.isInteger(id)
        ? db.prepare('SELECT * FROM persons WHERE id = ?').get(id)
        : null;
      if (!person) return res.status(400).json({ error: 'unknown person_id' });
      res.cookie(DEV_COOKIE, String(person.id), {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 30 * 24 * 3600 * 1000,
      });
      res.json({ ok: true, person: publicPerson(person) });
    });

    app.post('/api/auth/dev/logout', (req, res) => {
      res.clearCookie(DEV_COOKIE);
      res.json({ ok: true });
    });

    app.use((req, res, next) => {
      console.error("[dev-mw] req.cookies=", JSON.stringify(req.cookies), "hdr=", req.headers.cookie); const id = Number(req.cookies?.[DEV_COOKIE]);
      req.person = Number.isInteger(id)
        ? db.prepare('SELECT * FROM persons WHERE id = ?').get(id) || null
        : null;
      next();
    });
    return;
  }

  // Production: OIDC via Authentik.
  // NOTE: package is ESM-only in newer versions; import dynamically so this module
  // stays valid ESM and only fails at runtime (when actually logging in), not at startup.
  const { auth } = await import('express-openid-connect');
  const clientID = process.env.AUTHENTIK_CLIENT_ID;
  const clientSecret = process.env.AUTHENTIK_CLIENT_SECRET;
  const secret = process.env.SESSION_SECRET;
  if (!clientID || !clientSecret || !secret) {
    throw new Error(
      'AUTHENTIK_CLIENT_ID, AUTHENTIK_CLIENT_SECRET and SESSION_SECRET are required ' +
      '(or set DEV_MODE=1 for local development)'
    );
  }

  app.use(auth({
    authRequired: false, // API returns 401 JSON; frontend redirects to /api/auth/login on 401
    issuerBaseURL: process.env.AUTHENTIK_ISSUER || 'https://auth.kaisystems.nl',
    clientID,
    clientSecret,
    secret,
    baseURL: '/api/auth',
    routes: { callback: '/callback' },
    authorizationParams: { scope: 'openid profile email groups' },
  }));

  const adminGroup = process.env.ADMIN_GROUP || 'benzine-admins';
  app.use((req, res, next) => {
    if (req.oidc && req.oidc.isAuthenticated()) {
      // Map OIDC claims -> person (auto-creates unknown users, promotes admin group).
      req.person = findOrCreatePersonFromOidc(db, req.oidc.user || {}, adminGroup);
    }
    next();
  });
}

export function requireAuth(req, res, next) {
  if (!req.person) return res.status(401).json({ error: 'not authenticated' });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.person) return res.status(401).json({ error: 'not authenticated' });
  if (!req.person.is_admin) return res.status(403).json({ error: 'admin only' });
  next();
}
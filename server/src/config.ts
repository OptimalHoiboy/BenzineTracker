// Central env config. Getters keep values lazy: env can be set after module
// import (tests do this), and nothing reads process.env at load time.

const devModeValues = ['1', 'true', 'yes']

export const config = {
  get port(): number {
    return Number(process.env.PORT || 3000)
  },
  get dbPath(): string {
    return process.env.DB_PATH || 'data/benzine.db'
  },
  get devMode(): boolean {
    return devModeValues.includes(String(process.env.DEV_MODE || '').toLowerCase())
  },
  get authentikIssuer(): string {
    return process.env.AUTHENTIK_ISSUER || ''
  },
  /** Origin allowed by CSP form-action (OIDC form_post target). Defaults to
   *  the issuer origin; override with AUTH_FORM_ACTION_ORIGIN when the IdP
   *  lives on a different origin than the issuer. */
  get formActionOrigin(): string {
    return process.env.AUTH_FORM_ACTION_ORIGIN || this.authentikIssuer
  },
  get adminGroup(): string {
    return process.env.ADMIN_GROUP || 'benzine-admins'
  },
  /** IANA timezone used to interpret user-entered dates (e.g.
   *  Europe/Amsterdam). Sent to the frontend as a <meta> tag and used for
   *  "today" defaults; stored dates stay calendar dates (YYYY-MM-DD). */
  get tz(): string {
    return process.env.APP_TIMEZONE || 'Europe/Amsterdam'
  },
  get clientId(): string | undefined {
    return process.env.AUTHENTIK_CLIENT_ID
  },
  get clientSecret(): string | undefined {
    return process.env.AUTHENTIK_CLIENT_SECRET
  },
  get sessionSecret(): string | undefined {
    return process.env.SESSION_SECRET
  },
}

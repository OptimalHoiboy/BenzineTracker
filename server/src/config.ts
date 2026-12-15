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
    return process.env.AUTHENTIK_ISSUER || 'https://auth.kaisystems.nl'
  },
  get adminGroup(): string {
    return process.env.ADMIN_GROUP || 'benzine-admins'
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

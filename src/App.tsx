import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Fuel, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { cn } from '@/lib/utils'
import { Dashboard } from '@/views/Dashboard'
import { Calendar } from '@/views/Calendar'
import { Stats } from '@/views/Stats'
import { People } from '@/views/People'
import { Admin } from '@/views/Admin'
import { QrPage } from '@/views/QrPage'
import { Login } from '@/views/Login'

const NAV = [
  { to: '/', label: 'Dashboard', end: true, accent: 'text-primary' },
  { to: '/mensen', label: 'Mensen', end: false, accent: 'text-sky-600 dark:text-sky-400' },
  { to: '/kalender', label: 'Kalender', end: false, accent: 'text-violet-600 dark:text-violet-400' },
  { to: '/stats', label: 'Stats', end: false, accent: 'text-amber-600 dark:text-amber-400' },
]

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200',
    isActive
      ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/30'
      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
  )

export default function App() {
  const { me, error, reload } = useMe()
  const location = useLocation()

  const logout = async () => {
    // OIDC mode: /api/auth/logout is the express-openid-connect route that clears
    // the session and redirects to Authentik's end-session endpoint (RP-initiated
    // logout), so the SSO session ends too. Dev mode: clear the dev cookie.
    // import.meta.env.DEV is statically replaced by Vite, so the dev branch is
    // stripped from production bundles entirely.
    const devLogout = import.meta.env.DEV
      ? await fetch('/api/auth/config')
          .then((r) => r.json())
          .catch(() => ({ dev: false }))
      : { dev: false }
    if (devLogout.dev) {
      await fetch('/api/auth/dev/logout', { method: 'POST' }).catch(() => undefined)
      window.location.href = '/'
    } else {
      window.location.href = '/api/auth/logout'
    }
  }

  // The QR page is public by design: the token is the credential, no login needed.
  // Render it outside the auth guards, but still inside a Routes wrapper so
  // useParams() gets its Route context (a bare <QrPage /> would see token=undefined).
  if (location.pathname.startsWith('/qr/')) {
    return (
      <Routes>
        <Route path="/qr/:token" element={<QrPage />} />
      </Routes>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-sm text-destructive">{error}</p>
      </div>
    )
  }

  if (me === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="animate-pulse text-sm text-muted-foreground">Laden…</p>
      </div>
    )
  }

  if (me === null) return <Login />

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-40 border-b-2 border-border bg-background/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-teal-500 shadow-md shadow-primary/30">
              <Fuel className="h-4 w-4 text-white" />
            </div>
            <span className="whitespace-nowrap bg-gradient-to-r from-primary to-teal-500 bg-clip-text font-bold tracking-tight text-transparent">
              BenzineTracker
            </span>
          </div>
          <nav className="order-last flex w-full items-center gap-1 overflow-x-auto sm:order-none sm:w-auto sm:flex-1">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={navClass}>
                {({ isActive }) => (
                  <span className={isActive ? undefined : n.accent}>{n.label}</span>
                )}
              </NavLink>
            ))}
            {me.person.is_admin && (
              <NavLink to="/beheer" className={navClass}>
                Beheer
              </NavLink>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            <span className="hidden text-sm text-muted-foreground sm:inline">{me.person.name}</span>
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Uitloggen">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="h-[2px] bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      </header>

      <main key={location.pathname} className="mx-auto max-w-5xl animate-fade-in-up px-4 py-6">
        <Routes location={location}>
          <Route path="/qr/:token" element={<QrPage />} />
          <Route path="/" element={<Dashboard me={me} onReload={reload} />} />
          <Route path="/mensen" element={<People me={me} />} />
          <Route path="/kalender" element={<Calendar me={me} />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/beheer" element={me.person.is_admin ? <Admin me={me} /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

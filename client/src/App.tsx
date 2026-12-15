import { useCallback, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { api, type MeResponse } from '@/api'
import { Button } from '@/components/ui/button'
import { Fuel, LogOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Dashboard } from '@/views/Dashboard'
import { Calendar } from '@/views/Calendar'
import { Charts } from '@/views/Charts'
import { Admin } from '@/views/Admin'
import { QrPage } from '@/views/QrPage'
import { Login } from '@/views/Login'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/kalender', label: 'Kalender', end: false },
  { to: '/grafiek', label: 'Grafiek', end: false },
]

export default function App() {
  const [me, setMe] = useState<MeResponse | null | undefined>(undefined) // undefined = loading, null = unauth
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(() => {
    api.get<MeResponse>('/api/me').then(setMe).catch((e) => {
      if (e.status === 401) setMe(null)
      else setErr(e.message)
    })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const logout = async () => {
    await fetch('/api/auth/dev/logout', { method: 'POST' }).catch(() => undefined)
    setMe(null)
    window.location.href = '/'
  }

  if (err) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-sm text-destructive">{err}</p>
      </div>
    )
  }

  if (me === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Laden…</p>
      </div>
    )
  }

  if (me === null) return <Login />

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Fuel className="h-4 w-4 text-primary" />
            </div>
            <span className="font-bold tracking-tight">BenzineTracker</span>
          </div>
          <nav className="flex flex-1 items-center gap-1 overflow-x-auto">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                {n.label}
              </NavLink>
            ))}
            {me.person.is_admin && (
              <NavLink
                to="/beheer"
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                Beheer
              </NavLink>
            )}
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-muted-foreground sm:inline">{me.person.name}</span>
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Uitloggen">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <Routes>
          <Route path="/qr/:token" element={<QrPage />} />
          <Route path="/" element={<Dashboard me={me} onReload={load} />} />
          <Route path="/kalender" element={<Calendar />} />
          <Route path="/grafiek" element={<Charts />} />
          <Route path="/beheer" element={me.person.is_admin ? <Admin me={me} /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

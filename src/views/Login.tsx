import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Fuel, Loader2, UserPlus } from 'lucide-react'
import type { Person } from '@/api/types'

// Dev-login (pick-a-person cookie login) exists only in dev builds. Vite
// statically replaces import.meta.env.DEV, so the whole DevLogin component
// and its /api/auth/dev/* fetches are stripped from production bundles.
const DEV = import.meta.env.DEV

export function Login() {
  // Production mode: go straight to OIDC login (Authentik). No dev code below
  // is reachable — the component below returns before any dev fetch runs.
  const [persons, setPersons] = useState<Person[] | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!DEV) {
      window.location.href = '/api/auth/login' // productie: OIDC via Authentik
      return
    }
    fetch('/api/auth/dev/persons')
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (p && Array.isArray(p)) setPersons(p)
        else window.location.href = '/api/auth/login'
      })
      .catch(() => setErr('Geen verbinding met de server.'))
  }, [])

  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)

  const createPerson = async () => {
    const name = newName.trim()
    if (!name || creating) return
    setCreating(true)
    setErr(null)
    try {
      const res = await fetch('/api/auth/dev/persons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      if (!res.ok) throw new Error((await res.json()).error || String(res.status))
      const { person } = await res.json()
      setPersons((prev) => [...(prev ?? []), person])
      setNewName('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  const login = async (id: number) => {
    setBusy(id)
    setErr(null)
    try {
      const res = await fetch('/api/auth/dev/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ person_id: id }),
      })
      if (!res.ok) throw new Error((await res.json()).error || String(res.status))
      window.location.href = '/'
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(null)
    }
  }

  if (err) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-sm text-destructive">{err}</p>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-accent/70 via-background to-background p-4">
      <Card className="w-full max-w-sm animate-fade-in-up shadow-lg shadow-primary/10">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-teal-500 shadow-lg shadow-primary/30">
            <Fuel className="h-7 w-7 text-white" />
          </div>
          <CardTitle className="bg-gradient-to-r from-primary to-teal-500 bg-clip-text text-xl text-transparent">
            BenzineTracker
          </CardTitle>
          <CardDescription>Wie ben je?</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {persons === null ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && createPerson()}
                  placeholder="Nieuwe testgebruiker…"
                  className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
                <Button size="sm" variant="outline" onClick={createPerson} disabled={creating || !newName.trim()}>
                  <UserPlus className="mr-1 h-4 w-4" /> Maak
                </Button>
              </div>
              {persons.map((p) => (
              <Button
                key={p.id}
                size="lg"
                variant={p.id === 1 ? 'default' : 'secondary'}
                onClick={() => login(p.id)}
                disabled={busy !== null}
                className="shadow-sm"
              >
                  {busy === p.id ? 'Bezig…' : p.name}
                  {p.is_admin ? ' · admin' : ''}
                </Button>
              ))}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
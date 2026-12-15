import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Fuel, Loader2 } from 'lucide-react'
import type { Person } from '@/api/types'

export function Login() {
  const [persons, setPersons] = useState<Person[] | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/auth/dev/persons')
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (p && Array.isArray(p)) setPersons(p)
        else window.location.href = '/api/auth/login' // productie: OIDC via Authentik
      })
      .catch(() => setErr('Geen verbinding met de server.'))
  }, [])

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
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Fuel className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-xl">BenzineTracker</CardTitle>
          <CardDescription>Wie ben je?</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {persons === null ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            persons.map((p) => (
              <Button
                key={p.id}
                size="lg"
                variant={p.id === 1 ? 'default' : 'secondary'}
                onClick={() => login(p.id)}
                disabled={busy !== null}
              >
                {busy === p.id ? 'Bezig…' : p.name}
                {p.is_admin ? ' · admin' : ''}
              </Button>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}

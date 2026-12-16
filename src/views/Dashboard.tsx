import { useCallback, useEffect, useState } from 'react'
import { api } from '@/api/client'
import type { Filling, MeResponse, Person, Trip } from '@/api/types'
import { SaldoCard } from '@/components/app/SaldoCard'
import { TripForm } from '@/components/app/TripForm'
import { FillingForm } from '@/components/app/FillingForm'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CarFront, Droplets } from 'lucide-react'
import { personSaldo } from '@/lib/saldo'
import { usePinnedPersons } from '@/hooks/use-pinned'

interface DashboardProps {
  me: MeResponse
  onReload: () => void
}

export function Dashboard({ me, onReload }: DashboardProps) {
  const [trips, setTrips] = useState<Trip[]>([])
  const [fillings, setFillings] = useState<Filling[]>([])
  const [persons, setPersons] = useState<Person[]>([])
  const [err, setErr] = useState<string | null>(null)
  const { isPinned, toggle } = usePinnedPersons()

  const load = useCallback(async () => {
    try {
      const [t, f, p] = await Promise.all([
        api.get<Trip[]>('/api/trips?limit=1000'),
        api.get<Filling[]>('/api/fillings?limit=1000'),
        api.get<Person[]>('/api/persons'),
      ])
      setTrips(t)
      setFillings(f)
      setPersons(p)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (err) return <p className="text-sm text-destructive">{err}</p>

  // Own card first (never pinnable — no duplicates), then pinned people
  // (in pin order), then fill up with the most recent travellers — max 5.
  const lastTripOf = (id: number) =>
    trips.filter((t) => t.person_id === id).reduce((max, t) => (t.date > max ? t.date : max), '')
  const pinnedPersons = persons.filter((p) => isPinned(p.id) && p.id !== me.person.id)
  const recentOthers = [...persons]
    .filter((p) => !isPinned(p.id) && p.id !== me.person.id)
    .sort((a, b) => lastTripOf(b.id).localeCompare(lastTripOf(a.id)))
    .slice(0, Math.max(0, 4 - pinnedPersons.length))
  const shown = [me.person, ...pinnedPersons, ...recentOthers]

  const myTrips = trips.filter((t) => t.person_id === me.person.id)
  const myFillings = fillings.filter((f) => f.person_id === me.person.id)

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((p) => (
          <SaldoCard
            key={p.id}
            name={p.id === me.person.id ? `${p.name} (jij)` : p.name}
            liters={personSaldo(trips, fillings, p.id)}
            highlight={p.id === me.person.id}
            pinned={p.id !== me.person.id && isPinned(p.id)}
            onPinToggle={p.id !== me.person.id ? () => toggle(p.id) : undefined}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {shown.length >= 5
          ? 'Maximaal 5 kaarten — pas je pins aan via het tabblad Mensen.'
          : 'Meer personen op je dashboard? Pin ze via het tabblad Mensen.'}
      </p>

      <TripForm cars={me.cars} persons={persons} defaultPersonId={me.person.id} onSaved={onReload} />
      <FillingForm cars={me.cars} me={me} onSaved={onReload} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CarFront className="h-4 w-4 text-primary" />
              Jouw laatste ritten
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead>
                  <TableHead>Auto</TableHead>
                  <TableHead className="text-right">KM</TableHead>
                  <TableHead className="text-right">L/100km</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {myTrips.slice(0, 10).map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="tabular-nums">{t.date.slice(0, 10)}</TableCell>
                    <TableCell>{t.car_name}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.km}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t.l_100km_override != null ? (
                        <Badge variant="secondary">{t.l_100km_override}</Badge>
                      ) : (
                        t.avg_l_100km.toFixed(1)
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {myTrips.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                      Nog geen ritten.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Droplets className="h-4 w-4 text-primary" />
              Jouw laatste tankbeurten
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead>
                  <TableHead>Auto</TableHead>
                  <TableHead className="text-right">Liters</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {myFillings.slice(0, 10).map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="tabular-nums">{f.date.slice(0, 10)}</TableCell>
                    <TableCell>{f.car_name}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-primary">
                      +{f.liters.toFixed(1)}
                    </TableCell>
                  </TableRow>
                ))}
                {myFillings.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                      Nog geen tankbeurten.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
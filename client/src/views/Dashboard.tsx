import { useCallback, useEffect, useState } from 'react'
import { api, type Car, type Filling, type MeResponse, type Person, type Trip } from '@/api'
import { SaldoCard } from '@/components/SaldoCard'
import { TripForm } from '@/components/TripForm'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CarFront, Droplets } from 'lucide-react'

interface DashboardProps {
  me: MeResponse
  onReload: () => void
}

function consumed(trips: Trip[]): number {
  return trips.reduce((sum, t) => sum + (t.km / 100) * (t.l_100km_override ?? t.avg_l_100km), 0)
}

export function Dashboard({ me, onReload }: DashboardProps) {
  const [trips, setTrips] = useState<Trip[]>([])
  const [fillings, setFillings] = useState<Filling[]>([])
  const [persons, setPersons] = useState<{ id: number; name: string }[]>([])
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [t, f, p] = await Promise.all([
        api.get<Trip[]>('/api/trips?limit=100'),
        api.get<Filling[]>('/api/fillings?limit=100'),
        api.get<Person[]>('/api/persons'),
      ])
      setTrips(t)
      setFillings(f)
      setPersons(p.map((x) => ({ id: x.id, name: x.name })))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (err) return <p className="text-sm text-destructive">{err}</p>

  const saldos = persons.map((p) => ({
    ...p,
    liters:
      fillings.filter((f) => f.person_id === p.id).reduce((s, f) => s + f.liters, 0) -
      consumed(trips.filter((t) => t.person_id === p.id)),
  }))

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {saldos.map((s) => (
          <SaldoCard key={s.id} name={s.name} liters={s.liters} highlight={s.id === me.person.id} />
        ))}
        {me.cars.map((c: Car) => (
          <Card key={c.id}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{c.name}</CardTitle>
              <CarFront className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold tabular-nums">
                {c.avg_l_100km.toFixed(1)} <span className="text-sm font-medium text-muted-foreground">L/100km</span>
              </div>
              <p className="text-xs text-muted-foreground">gemiddeld verbruik</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <TripForm cars={me.cars} persons={persons} defaultPersonId={me.person.id} onSaved={onReload} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CarFront className="h-4 w-4 text-primary" />
              Laatste ritten
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead>
                  <TableHead>Persoon</TableHead>
                  <TableHead>Auto</TableHead>
                  <TableHead className="text-right">KM</TableHead>
                  <TableHead className="text-right">L/100km</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trips.slice(0, 10).map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="tabular-nums">{t.date.slice(0, 10)}</TableCell>
                    <TableCell>{t.person_name}</TableCell>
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
                {trips.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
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
              Laatste tankbeurten
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead>
                  <TableHead>Persoon</TableHead>
                  <TableHead>Auto</TableHead>
                  <TableHead className="text-right">Liters</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fillings.slice(0, 10).map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="tabular-nums">{f.date.slice(0, 10)}</TableCell>
                    <TableCell>{f.person_name}</TableCell>
                    <TableCell>{f.car_name}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-primary">
                      +{f.liters.toFixed(1)}
                    </TableCell>
                  </TableRow>
                ))}
                {fillings.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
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

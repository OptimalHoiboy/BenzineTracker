import { useEffect, useState } from 'react'
import { api } from '@/api/client'
import type { Car, Trip } from '@/api/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BarChart3, CarFront, PieChart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { thisMonthInAppTz } from '@/lib/utils'

const BAR_COLORS = ['bg-primary', 'bg-amber-500']

export function Stats() {
  const [data, setData] = useState<{ trips: Trip[]; cars: Car[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([api.get<Trip[]>('/api/trips?limit=1000'), api.get<Car[]>('/api/cars')])
      .then(([trips, cars]) => setData({ trips, cars }))
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)))
  }, [])

  if (err) return <p className="text-sm text-destructive">{err}</p>
  if (!data) return <p className="text-sm text-muted-foreground">Laden…</p>

  const { trips, cars } = data
  const litersOf = (t: Trip) => (t.km / 100) * (t.l_100km_override ?? t.avg_l_100km)

  const byMonth: Record<string, Record<string, number>> = {}
  for (const t of trips) {
    const m = t.date.slice(0, 7)
    byMonth[m] = byMonth[m] ?? {}
    byMonth[m][t.car_name] = (byMonth[m][t.car_name] ?? 0) + litersOf(t)
  }
  const months = Object.keys(byMonth).sort().slice(-6)
  const maxL = Math.max(1, ...months.flatMap((m) => Object.values(byMonth[m])))

  const thisMonth = thisMonthInAppTz()
  const perPerson: Record<string, number> = {}
  for (const t of trips.filter((t) => t.date.startsWith(thisMonth))) {
    perPerson[t.person_name] = (perPerson[t.person_name] ?? 0) + litersOf(t)
  }
  const total = Object.values(perPerson).reduce((a, b) => a + b, 0)

  return (
    <div className="grid gap-4">
      {/* Car averages — moved here from the dashboard */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cars.map((c) => (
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

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4 text-primary" />
            Verbruik per auto per maand
          </CardTitle>
        </CardHeader>
        <CardContent>
          {months.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nog geen data.</p>
          ) : (
            months.map((m) => (
              <div key={m} className="mb-4 last:mb-0">
                <div className="mb-1.5 text-sm font-semibold capitalize">{m}</div>
                {cars.map((c, i) => {
                  const l = byMonth[m]?.[c.name] ?? 0
                  return (
                    <div key={c.id} className="mb-1 flex items-center gap-2 text-sm">
                      <span className="w-32 shrink-0 truncate text-muted-foreground">{c.name}</span>
                      <div className="h-4 flex-1 overflow-hidden rounded bg-muted">
                        <div
                          className={cn('h-full origin-left rounded animate-grow-x', BAR_COLORS[i % 2])}
                          style={{ width: `${Math.max(l > 0 ? 2 : 0, (l / maxL) * 100)}%` }}
                        />
                      </div>
                      <span className="w-16 shrink-0 text-right tabular-nums">{l.toFixed(1)} L</span>
                    </div>
                  )
                })}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <PieChart className="h-4 w-4 text-primary" />
            Verdeling {thisMonth}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {total === 0 ? (
            <p className="text-sm text-muted-foreground">Geen ritten deze maand.</p>
          ) : (
            <>
              <div className="flex h-6 overflow-hidden rounded-lg">
                {Object.entries(perPerson).map(([name, l], i) => (
                  <div
                    key={name}
                    className={cn('flex origin-left items-center justify-center text-xs font-semibold text-white animate-grow-x', BAR_COLORS[i % 2])}
                    style={{ width: `${(l / total) * 100}%` }}
                  >
                    {name} {((l / total) * 100).toFixed(0)}%
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Totaal {total.toFixed(1)} L verbruikt deze maand.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
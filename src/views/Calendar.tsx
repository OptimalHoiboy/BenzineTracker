import { useCallback, useEffect, useState } from 'react'
import { api } from '@/api/client'
import type { Reservation, Trip } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const PERSON_COLORS: Record<number, string> = { 1: 'bg-primary', 2: 'bg-amber-500' }
const RES_COLOR = 'bg-violet-500'

function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1)
  const startDow = (first.getDay() + 6) % 7 // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (number | null)[] = []
  for (let i = 0; i < startDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

export function Calendar() {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [trips, setTrips] = useState<Trip[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [t, r] = await Promise.all([
        api.get<Trip[]>('/api/trips?limit=1000'),
        api.get<Reservation[]>('/api/reservations'),
      ])
      setTrips(t)
      setReservations(r)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (err) return <p className="text-sm text-destructive">{err}</p>

  const iso = (d: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const todayIso = new Date().toISOString().slice(0, 10)
  const cells = monthGrid(year, month)
  const monthName = new Date(year, month, 1).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })

  const prev = () => {
    if (month === 0) { setMonth(11); setYear(year - 1) } else setMonth(month - 1)
  }
  const next = () => {
    if (month === 11) { setMonth(0); setYear(year + 1) } else setMonth(month + 1)
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base capitalize">{monthName}</CardTitle>
          <div className="flex gap-1">
            <Button variant="outline" size="icon" onClick={prev} aria-label="Vorige maand">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={next} aria-label="Volgende maand">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1">
            {['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => (
              <div key={d} className="pb-1 text-center text-xs font-medium uppercase text-muted-foreground">
                {d}
              </div>
            ))}
            {cells.map((d, i) => (
              <div
                key={i}
                className={cn(
                  'min-h-20 rounded-lg border bg-card p-1.5 text-xs',
                  d === null && 'border-transparent bg-transparent',
                  d !== null && iso(d) === todayIso && 'border-primary bg-accent/50 ring-1 ring-primary',
                )}
              >
                {d !== null && (
                  <>
                    <div className="mb-1 font-semibold text-muted-foreground tabular-nums">{d}</div>
                    {trips
                      .filter((t) => t.date.startsWith(iso(d)))
                      .slice(0, 2)
                      .map((t) => (
                        <div key={t.id} className="mb-0.5 flex items-center gap-1 truncate" title={`${t.person_name}: ${t.km} km`}>
                          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', PERSON_COLORS[t.person_id] ?? 'bg-muted-foreground')} />
                          {t.km} km
                        </div>
                      ))}
                    {reservations
                      .filter((r) => r.date_start.slice(0, 10) <= iso(d) && r.date_end.slice(0, 10) >= iso(d))
                      .slice(0, 1)
                      .map((r) => (
                        <div key={r.id} className="mb-0.5 flex items-center gap-1 truncate" title={`Reservering ${r.person_name}: ${r.car_name}`}>
                          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', RES_COLOR)} />
                          {r.car_name.split(' ')[0]}
                        </div>
                      ))}
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" /> Kai</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> Zusje</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-500" /> reservering</span>
          </div>
        </CardContent>
      </Card>

      {reservations.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Reserveringen</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {reservations.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                <div>
                  <span className="font-medium">{r.car_name}</span>
                  <span className="text-muted-foreground"> · {r.person_name}</span>
                  {r.note && <span className="text-muted-foreground"> · {r.note}</span>}
                </div>
                <Badge variant="secondary" className="tabular-nums">
                  {r.date_start.slice(0, 10)} → {r.date_end.slice(0, 10)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

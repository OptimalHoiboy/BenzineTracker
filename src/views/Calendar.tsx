import { Fragment, useCallback, useEffect, useState } from 'react'
import { api } from '@/api/client'
import { CarFilter, ALL_CARS } from '@/components/app/CarFilter'
import type { MeResponse, Person, Trip } from '@/api/types'
import { ReservationForm } from '@/components/app/ReservationForm'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Reservation } from '@/api/types'
import { ReservationEditDialog } from '@/views/Admin'

const VIEW_KEY = '***'

type CalView = 'week' | 'month'

function startOfWeek(d: Date): Date {
  const x = new Date(d)
  const day = (x.getDay() + 6) % 7 // Monday = 0
  x.setDate(x.getDate() - day)
  x.setHours(0, 0, 0, 0)
  return x
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function iso(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

interface CalendarProps {
  me: MeResponse
}

const CAR_FILTER_KEY = '***'
function carFilterParam(v: string | null): string {
  if (!v || v === ALL_CARS) return ''
  return `&car_id=${v}`
}

export function Calendar({ me }: CalendarProps) {
  const [view, setView] = useState<CalView>(() => (localStorage.getItem(VIEW_KEY) === 'month' ? 'month' : 'week'))
  const [anchor, setAnchor] = useState<Date>(new Date())
  const [trips, setTrips] = useState<Trip[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [persons, setPersons] = useState<Person[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [carFilter, setCarFilter] = useState<string>(() => localStorage.getItem('bt.carFilter') ?? ALL_CARS)
  const [editRes, setEditRes] = useState<Reservation | null>(null)
  const isAdmin = me.person.is_admin

  const switchView = (v: CalView) => {
    setView(v)
    localStorage.setItem(VIEW_KEY, v)
  }

  const load = useCallback(async () => {
    try {
      const [t, r, p] = await Promise.all([
        api.get<Trip[]>(`/api/trips?limit=1000${carFilterParam(carFilter)}`),
        api.get<Reservation[]>('/api/reservations'),
        api.get<Person[]>('/api/persons'),
      ])
      setTrips(t)
      setReservations(r)
      setPersons(p)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [carFilter])

  useEffect(() => {
    load()
  }, [load])

  if (err) return <p className="text-sm text-destructive">{err}</p>

  const today = new Date()
  const weekStart = startOfWeek(anchor)

  const nav = (dir: -1 | 1) => {
    if (view === 'week') setAnchor(addDays(weekStart, dir * 7))
    else {
      const d = new Date(anchor)
      d.setMonth(d.getMonth() + dir)
      setAnchor(d)
    }
  }

  const title =
    view === 'week'
      ? `${weekStart.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })} – ${addDays(weekStart, 6).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : anchor.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })

  const todayIso = iso(new Date())
  const resFor = (day: string) => reservations.filter((r) => r.date_start.slice(0, 10) <= day && r.date_end.slice(0, 10) >= day)
  const tripsFor = (day: string) => trips.filter((t) => t.date.startsWith(day))
  const resLabel = (r: Reservation) =>
    r.start_time ? `${r.date_start.slice(0, 10)} ${r.start_time}${r.end_time ? `–${r.end_time}` : ''}` : r.date_start.slice(0, 10)
  // Only upcoming reservations (today or later) are useful here.
  const upcoming = reservations.filter((r) => r.date_end.slice(0, 10) >= todayIso)

  const selectCarFilter = (v: string) => {
    setCarFilter(v)
    localStorage.setItem('bt.carFilter', v)
  }

  return (
    <div className="grid gap-4">
      <CarFilter cars={me.cars} selected={carFilter} onChange={selectCarFilter} />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold capitalize">{title}</h2>
          <Button variant="outline" size="icon" onClick={() => nav(-1)} aria-label="Vorige">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={() => nav(1)} aria-label="Volgende">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex gap-1">
          <Button variant={view === 'week' ? 'default' : 'outline'} size="sm" onClick={() => switchView('week')}>
            Week
          </Button>
          <Button variant={view === 'month' ? 'default' : 'outline'} size="sm" onClick={() => switchView('month')}>
            Maand
          </Button>
        </div>
      </div>

      {view === 'week' ? (
        <WeekView
          days={Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))}
          todayIso={iso(today)}
          tripsFor={tripsFor}
          resFor={resFor}
          personName={(id) => persons.find((p) => p.id === id)?.name ?? '?'}
          resLabel={resLabel}
        />
      ) : (
        <MonthView
          anchor={anchor}
          todayIso={iso(today)}
          tripsFor={tripsFor}
          resFor={resFor}
          resLabel={resLabel}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-1">
        <ReservationForm cars={me.cars} onSaved={load} />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Reserveringen</CardTitle>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">Geen reserveringen.</p>
          ) : (
            <div className="grid gap-2">
              {upcoming.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <span className="font-medium">{r.car_name}</span>
                    <span className="text-muted-foreground"> · {r.person_name}</span>
                    {r.note && <span className="text-muted-foreground"> · {r.note}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-muted-foreground">
                      {resLabel(r)} → {r.end_time && r.date_end === r.date_start.slice(0, 10) ? r.end_time : r.date_end.slice(0, 10)}
                    </span>
                    {(isAdmin || r.person_id === me.person.id) && (
                      <>
                        {isAdmin && (
                          <Button variant="outline" size="sm" onClick={() => setEditRes(r)}>
                            <Pencil className="h-3.5 w-3.5" /> Wijzig
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          title="Verwijder reservering"
                          onClick={async () => {
                            try {
                              await api.del(`/api/reservations/${r.id}`)
                              load()
                            } catch (e) {
                              setErr(e instanceof Error ? e.message : String(e))
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <ReservationEditDialog reservation={editRes} cars={me.cars} onClose={() => setEditRes(null)} onSaved={load} />
    </div>
  )
}

function WeekView({
  days,
  todayIso,
  tripsFor,
  resFor,
  personName,
}: {
  days: Date[]
  todayIso: string
  tripsFor: (day: string) => Trip[]
  resFor: (day: string) => Reservation[]
  personName: (id: number) => string
  resLabel: (r: Reservation) => string
}) {
  // Google Calendar-achtige weekweergave: uurrijen 7:00-22:00.
  const hours = Array.from({ length: 16 }, (_, i) => i + 7) // 7:00 t/m 22:00

  const resHour = (r: Reservation): number | null =>
    r.start_time ? parseInt(r.start_time.split(':')[0], 10) : null

  return (
    <div className="overflow-x-auto rounded-lg border bg-background">
      <div className="grid min-w-[700px] grid-cols-[3.5rem_repeat(7,1fr)]">
        {/* Header: lege hoek + dag-namen */}
        <div className="sticky top-0 z-10 border-b bg-background p-2" />
        {days.map((d) => {
          const key = iso(d)
          const isToday = key === todayIso
          return (
            <div
              key={key}
              className={cn(
                'sticky top-0 z-10 border-b border-l p-2 text-center text-xs font-semibold',
                isToday && 'bg-primary/10 text-primary',
              )}
            >
              {d.toLocaleDateString('nl-NL', { weekday: 'short' })} {d.getDate()}
            </div>
          )
        })}

        {/* rijen per uur */}
        {hours.map((hour) => (
          <Fragment key={hour}>
            <div className="border-t p-1 pr-2 text-right text-[11px] tabular-nums text-muted-foreground">
              {hour}:00
            </div>
            {days.map((d) => {
              const key = iso(d)
              const isToday = key === todayIso
              const events = [
                // Ritten: datum-only, geen tijd => in elke uur-cel van die dag (compact weergeven)
                ...tripsFor(key).map((t) => ({ kind: 'trip' as const, id: `t${t.id}`, hour: null as number | null, t })),
                // Reserveringen: urend gebonden (start_time) of hele dag (null)
                ...resFor(key).map((r) => ({ kind: 'res' as const, id: `r${r.id}`, hour: resHour(r), r })),
              ]
              return (
                <div
                  key={`${key}-${hour}`}
                  className={cn('min-h-10 border-t border-l p-0.5 align-top', isToday && 'bg-primary/5')}
                >
                  {events
                    .filter((e) => e.hour === null || e.hour === hour)
                    .map((e) =>
                      e.kind === 'trip' ? (
                        <div
                          key={e.id}
                          className="mb-0.5 truncate rounded bg-primary/25 px-1 py-0.5 text-[11px] font-medium text-primary"
                          title={`${personName(e.t.person_id)}: ${e.t.km} km`}
                        >
                          {personName(e.t.person_id)}
                        </div>
                      ) : (
                        <div
                          key={e.id}
                          className="mb-0.5 truncate rounded bg-violet-500/25 px-1 py-0.5 text-[11px] font-medium text-violet-700"
                          title={`Reservering ${e.r.person_name}: ${e.r.car_name}`}
                        >
                          {e.r.car_name.split(' ')[0]}
                        </div>
                      ),
                    )}
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
    </div>
  )
}

function MonthView({
  anchor,
  todayIso,
  tripsFor,
  resFor,
  resLabel,
}: {
  anchor: Date
  todayIso: string
  tripsFor: (day: string) => Trip[]
  resFor: (day: string) => Reservation[]
  resLabel: (r: Reservation) => string
}) {
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const first = new Date(year, month, 1)
  const startDow = (first.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (Date | null)[] = []
  for (let i = 0; i < startDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))
  while (cells.length % 7 !== 0) cells.push(null)

  return (
    <div className="grid grid-cols-7 gap-1">
      {['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => (
        <div key={d} className="pb-1 text-center text-xs font-medium uppercase text-muted-foreground">
          {d}
        </div>
      ))}
      {cells.map((d, i) => {
        if (!d) return <div key={`e${i}`} />
        const key = iso(d)
        const isToday = key === todayIso
        return (
          <div
            key={key}
            className={cn(
              'min-h-20 rounded-lg border bg-card p-1.5 text-xs',
              isToday && 'border-primary bg-accent/50 ring-1 ring-primary',
            )}
          >
            <div className="mb-1 font-semibold tabular-nums text-muted-foreground">{d.getDate()}</div>
            {tripsFor(key).slice(0, 2).map((t) => (
              <div key={t.id} className="mb-0.5 truncate rounded bg-primary/25 px-1 font-medium text-primary" title={t.person_name}>
                {t.person_name}
              </div>
            ))}
            {resFor(key).slice(0, 1).map((r) => (
              <div key={r.id} className="mb-0.5 truncate rounded bg-violet-500/25 px-1 font-medium text-violet-700" title={`Reservering ${r.person_name}: ${r.car_name} (${resLabel(r)})`}>
                {r.car_name.split(' ')[0]}{r.start_time ? ` ${r.start_time}` : ''}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
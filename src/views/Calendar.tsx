import { Fragment, useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '@/api/client'
import { CarFilter } from '@/components/app/CarFilter'
import { ALL_CARS, useCarFilter } from '@/components/app/use-car-filter'
import type { MeResponse, Person, Trip } from '@/api/types'
import { ReservationForm } from '@/components/app/ReservationForm'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Reservation } from '@/api/types'
import { ReservationEditDialog } from '@/views/Admin'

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

function carFilterParam(v: string | null): string {
  if (!v || v === ALL_CARS) return ''
  return `&car_id=${v}`
}

export function Calendar({ me }: CalendarProps) {
  const [anchor, setAnchor] = useState<Date>(new Date())
  const [trips, setTrips] = useState<Trip[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [persons, setPersons] = useState<Person[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [carFilter, setCarFilter] = useCarFilter()
  const [editRes, setEditRes] = useState<Reservation | null>(null)
  const [detail, setDetail] = useState<{ kind: 'trip' | 'res'; trip?: Trip; res?: Reservation } | null>(null)
  const isAdmin = me.person.is_admin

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
    setAnchor(addDays(weekStart, dir * 7))
  }

  const title = `${weekStart.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })} – ${addDays(weekStart, 6).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' })}`

  const todayIso = iso(new Date())
  const resFor = (day: string) => reservations.filter((r) => r.date_start.slice(0, 10) <= day && r.date_end.slice(0, 10) >= day)
  const tripsFor = (day: string) => trips.filter((t) => t.date.startsWith(day))
  const resLabel = (r: Reservation) =>
    r.start_time ? `${r.date_start.slice(0, 10)} ${r.start_time}${r.end_time ? `–${r.end_time}` : ''}` : r.date_start.slice(0, 10)
  // Only upcoming reservations (today or later) are useful here.
  const upcoming = reservations.filter((r) => r.date_end.slice(0, 10) >= todayIso)

  return (
    <div className="grid gap-4">
      <CarFilter cars={me.cars} selected={carFilter} onChange={setCarFilter} />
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
      </div>

      <WeekView
        days={Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))}
        todayIso={iso(today)}
        tripsFor={tripsFor}
        resFor={resFor}
        personName={(id) => persons.find((p) => p.id === id)?.name ?? '?'}
        onOpenTrip={(t) => setDetail({ kind: 'trip', trip: t })}
        onOpenRes={(r) => setDetail({ kind: 'res', res: r })}
      />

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
      <EventDetailDialog detail={detail} onClose={() => setDetail(null)} />
    </div>
  )
}

function WeekView({
  days,
  todayIso,
  tripsFor,
  resFor,
  personName,
  onOpenTrip,
  onOpenRes,
}: {
  days: Date[]
  todayIso: string
  tripsFor: (day: string) => Trip[]
  resFor: (day: string) => Reservation[]
  personName: (id: number) => string
  onOpenTrip: (t: Trip) => void
  onOpenRes: (r: Reservation) => void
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
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => onOpenTrip(e.t)}
                          className="mb-0.5 block w-full truncate rounded bg-primary/25 px-1 py-0.5 text-left text-[11px] font-medium text-primary hover:bg-primary/40"
                          title={`${personName(e.t.person_id)}: ${e.t.km} km`}
                        >
                          {personName(e.t.person_id)}
                        </button>
                      ) : (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => onOpenRes(e.r)}
                          className="mb-0.5 block w-full truncate rounded bg-violet-500/25 px-1 py-0.5 text-left text-[11px] font-medium text-violet-700 hover:bg-violet-500/40"
                          title={`Reservering ${e.r.person_name}: ${e.r.car_name}`}
                        >
                          {e.r.car_name.split(' ')[0]}
                        </button>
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

/** Detail-dialoog: klik op een afspraak (rit of reservering) in de weekweergave.
 *  Gerenderd via portal naar document.body (zie CSS position-fixed-valkuil in de skill). */
function EventDetailDialog({
  detail,
  onClose,
}: {
  detail: { kind: 'trip' | 'res'; trip?: Trip; res?: Reservation } | null
  onClose: () => void
}) {
  if (!detail) return null
  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/40" onClick={onClose}>
      <div
        className="fixed left-1/2 top-1/2 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold">
            {detail.kind === 'trip' ? 'Rit' : 'Reservering'}
          </h3>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Sluiten">
            ✕
          </Button>
        </div>
        {detail.kind === 'trip' && detail.trip && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Persoon</dt>
            <dd className="font-medium">{detail.trip.person_name}</dd>
            <dt className="text-muted-foreground">Auto</dt>
            <dd className="font-medium">{detail.trip.car_name}</dd>
            <dt className="text-muted-foreground">Datum</dt>
            <dd className="tabular-nums">{detail.trip.date.slice(0, 10)}</dd>
            <dt className="text-muted-foreground">KM</dt>
            <dd className="tabular-nums">{detail.trip.km}</dd>
            <dt className="text-muted-foreground">Verbruik</dt>
            <dd className="tabular-nums">
              {detail.trip.l_100km_override != null
                ? `${detail.trip.l_100km_override} L/100km (override)`
                : `${detail.trip.avg_l_100km.toFixed(1)} L/100km (auto gemiddeld)`}
            </dd>
          </dl>
        )}
        {detail.kind === 'res' && detail.res && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Persoon</dt>
            <dd className="font-medium">{detail.res.person_name}</dd>
            <dt className="text-muted-foreground">Auto</dt>
            <dd className="font-medium">{detail.res.car_name}</dd>
            <dt className="text-muted-foreground">Van</dt>
            <dd className="tabular-nums">
              {detail.res.date_start.slice(0, 10)}
              {detail.res.start_time ? ` ${detail.res.start_time}` : ''}
            </dd>
            <dt className="text-muted-foreground">Tot</dt>
            <dd className="tabular-nums">
              {detail.res.date_end.slice(0, 10)}
              {detail.res.end_time ? ` ${detail.res.end_time}` : ''}
            </dd>
            {detail.res.note && (
              <>
                <dt className="text-muted-foreground">Notitie</dt>
                <dd>{detail.res.note}</dd>
              </>
            )}
          </dl>
        )}
      </div>
    </div>,
    document.body,
  )
}
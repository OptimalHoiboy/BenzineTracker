import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '@/api/client'
import { CarFilter } from '@/components/app/CarFilter'
import { ALL_CARS, useCarFilter } from '@/components/app/use-car-filter'
import { useDataRefresh, notifyDataChange } from '@/hooks/use-data-refresh'
import type { MeResponse, Person, Trip } from '@/api/types'
import { ReservationForm } from '@/components/app/ReservationForm'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { todayInAppTz } from '@/lib/utils'
import type { Reservation } from '@/api/types'
import { ReservationEditDialog } from '@/views/Admin'

function addMonths(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(1)
  x.setMonth(x.getMonth() + n)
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
  const [anchor, setAnchor] = useState<Date>(new Date(`${todayInAppTz()}T12:00:00Z`))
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
  // Elke data-wijziging (rit/tankbeurt op Dashboard) laadt de kalender direct her in.
  useDataRefresh(load)

  if (err) return <p className="text-sm text-destructive">{err}</p>

  // Calendar "today" follows the configured household timezone (APP_TIMEZONE),
  // not the browser's — so late-evening entries land on the right day.
  const today = new Date(`${todayInAppTz()}T12:00:00Z`)

  const nav = (dir: -1 | 1) => {
    setAnchor(addMonths(anchor, dir))
  }

  const title = anchor.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })

  const todayIso = iso(today)
  const resFor = (day: string) => reservations.filter((r) => r.date_start.slice(0, 10) <= day && r.date_end.slice(0, 10) >= day)
  const tripsFor = (day: string) => trips.filter((t) => t.date.startsWith(day))
  const resLabel = (r: Reservation) => {
    const d = r.date_start.slice(0, 10)
    const end = r.date_end.slice(0, 10)
    if (!r.start_time) return d === end ? d : `${d} → ${end}`
    return r.end_time ? `${d} ${r.start_time}–${r.end_time}` : `${d} ${r.start_time}`
  }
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

      <MonthView
        anchor={anchor}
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
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                  <div className="min-w-0">
                    <span className="font-medium">{r.car_name}</span>
                    <span className="text-muted-foreground"> · {r.person_name}</span>
                    {r.note && <span className="text-muted-foreground"> · {r.note}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums text-muted-foreground">
                      {resLabel(r)}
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
                              notifyDataChange()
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

/** Maandrooster: 7 kolommen (ma–zo), dagen van de maand; elke chip opent de detail-dialoog.
 *  Kai-besluit dec 2026: dit is de ENIGE kalenderweergave (week-view verwijderd). */
function MonthView({
  anchor,
  todayIso,
  tripsFor,
  resFor,
  personName,
  onOpenTrip,
  onOpenRes,
}: {
  anchor: Date
  todayIso: string
  tripsFor: (day: string) => Trip[]
  resFor: (day: string) => Reservation[]
  personName: (id: number) => string
  onOpenTrip: (t: Trip) => void
  onOpenRes: (r: Reservation) => void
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
            {tripsFor(key).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onOpenTrip(t)}
                className="mb-0.5 block w-full truncate rounded bg-primary/25 px-1 py-0.5 text-left font-medium text-primary hover:bg-primary/40"
                title={`${personName(t.person_id)}: ${t.km} km`}
              >
                {personName(t.person_id)}
              </button>
            ))}
            {resFor(key).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onOpenRes(r)}
                className="mb-0.5 block w-full truncate rounded bg-violet-500/25 px-1 py-0.5 text-left font-medium text-violet-700 hover:bg-violet-500/40"
                title={`Reservering ${r.person_name}: ${r.car_name}`}
              >
                {r.car_name.split(' ')[0]}{r.start_time ? ` ${r.start_time}` : ''}
              </button>
            ))}
          </div>
        )
      })}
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
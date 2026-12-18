import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/api/client'
import type { Filling, MeResponse, Person, Trip } from '@/api/types'
import { SaldoCard } from '@/components/app/SaldoCard'
import { TripForm } from '@/components/app/TripForm'
import { FillingForm } from '@/components/app/FillingForm'
import { CarFilter } from '@/components/app/CarFilter'
import { ALL_CARS, useCarFilter } from '@/components/app/use-car-filter'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CarFront, Check, Droplets, Pencil, Trash2 } from 'lucide-react'
import { personCarSaldo } from '@/lib/saldo'
import { usePinnedPersons } from '@/hooks/use-pinned'
import { useDataRefresh, notifyDataChange } from '@/hooks/use-data-refresh'

interface DashboardProps {
  me: MeResponse
  onReload: () => void
}

export function Dashboard({ me, onReload }: DashboardProps) {
  const [trips, setTrips] = useState<Trip[]>([])
  const [fillings, setFillings] = useState<Filling[]>([])
  const [persons, setPersons] = useState<Person[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [editingTripId, setEditingTripId] = useState<number | null>(null)
  const [editKm, setEditKm] = useState<string>('')
  const [editL100, setEditL100] = useState<string>('')
  const [editingFillingId, setEditingFillingId] = useState<number | null>(null)
  const [editLiters, setEditLiters] = useState<string>('')
  const { isPinned, toggle } = usePinnedPersons()
  const [carFilter, setCarFilter] = useCarFilter()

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
  // Elke data-wijziging (rit/tankbeurt ergens opgeslagen) laadt dit ook direct her in.
  useDataRefresh(load)

  // Filter data op geselecteerde auto ('all' = alle auto's)
  const carIds = useMemo(() => me.cars.map((c) => c.id), [me.cars])
  const filteredTrips = useMemo(
    () => (carFilter === ALL_CARS ? trips : trips.filter((t) => String(t.car_id) === carFilter)),
    [trips, carFilter],
  )
  const filteredFillings = useMemo(
    () => (carFilter === ALL_CARS ? fillings : fillings.filter((f) => String(f.car_id) === carFilter)),
    [fillings, carFilter],
  )

  // Saldo per kaart: bij 'all' = som van alle auto's; bij specifieke auto = dat autosaldo.
  // De opsomming per auto staat onder het totaal in de kaart (breakdown).
  const saldoFor = useCallback(
    (personId: number): number => {
      if (carFilter === ALL_CARS) {
        return carIds.reduce((s, cid) => s + personCarSaldo(trips, fillings, personId, cid), 0)
      }
      return personCarSaldo(filteredTrips, filteredFillings, personId, Number(carFilter))
    },
    [carFilter, trips, fillings, filteredTrips, filteredFillings, carIds],
  )
  // Opsomming per auto voor één persoon (alleen bij 'all'; bij een filtersel is er slecht één auto).
  const carBreakdown = useCallback(
    (personId: number): { name: string; liters: number }[] => {
      if (carFilter !== ALL_CARS) return []
      return carIds.map((cid) => ({
        name: me.cars.find((c) => c.id === cid)?.name ?? `Auto ${cid}`,
        liters: personCarSaldo(trips, fillings, personId, cid),
      }))
    },
    [carFilter, carIds, trips, fillings, me.cars],
  )

  if (err) return <p className="text-sm text-destructive">{err}</p>

  // Own card first (never pinnable — no duplicates), then pinned people (in pin
  // order), then fill up with the most recent travellers — max 5.
  const lastTripOf = (id: number) =>
    filteredTrips.filter((t) => t.person_id === id).reduce((max, t) => (t.date > max ? t.date : max), '')
  const pinnedPersons = persons.filter((p) => isPinned(p.id) && p.id !== me.person.id)
  const recentOthers = [...persons]
    .filter((p) => !isPinned(p.id) && p.id !== me.person.id)
    .sort((a, b) => lastTripOf(b.id).localeCompare(lastTripOf(a.id)))
    .slice(0, Math.max(0, 4 - pinnedPersons.length))
  const shown = [me.person, ...pinnedPersons, ...recentOthers]

  const myTrips = filteredTrips.filter((t) => t.person_id === me.person.id)

  const startEdit = (t: Trip) => {
    setEditingTripId(t.id)
    setEditKm(String(t.km))
    setEditL100(t.l_100km_override != null ? String(t.l_100km_override) : '')
  }

  const saveEdit = async (id: number) => {
    const km = Number(editKm)
    const l100 = editL100.trim() === '' ? null : Number(editL100)
    if (!Number.isFinite(km) || km <= 0) return
    await api.patch(`/api/trips/${id}`, { km, l_100km_override: l100 })
    setEditingTripId(null)
    onReload()
  }

  const saveFilling = async (id: number) => {
    const liters = Number(editLiters)
    if (!Number.isFinite(liters) || liters <= 0) return
    await api.patch<unknown>(`/api/fillings/${id}`, { liters })
    setEditingFillingId(null)
    onReload()
  }

  const deleteTrip = async (id: number) => {
    try {
      await api.del(`/api/trips/${id}`)
      notifyDataChange()
      load()
      onReload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const deleteFilling = async (id: number) => {
    try {
      await api.del(`/api/fillings/${id}`)
      notifyDataChange()
      load()
      onReload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="grid gap-4">
      <CarFilter cars={me.cars} selected={carFilter} onChange={setCarFilter} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        {shown.map((p) => (
          <SaldoCard
            key={p.id}
            name={p.id === me.person.id ? `${p.name} (jij)` : p.name}
            liters={saldoFor(p.id)}
            breakdown={carBreakdown(p.id)}
            highlight={p.id === me.person.id}
            pinned={p.id !== me.person.id && isPinned(p.id)}
            onPinToggle={p.id !== me.person.id ? () => toggle(p.id) : undefined}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {carFilter === ALL_CARS
          ? 'Alle auto\u2019s: totaal met opsomming per auto.'
          : 'Saldo, ritten en kalender zijn gefilterd op de gekozen auto.'}
      </p>

      <TripForm cars={me.cars} filterCarId={carFilter} onSaved={onReload} />
      <FillingForm cars={me.cars} filterCarId={carFilter} onSaved={onReload} />

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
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
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {myTrips.slice(0, 10).map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="tabular-nums">{t.date.slice(0, 10)}</TableCell>
                    <TableCell>{t.car_name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {editingTripId === t.id ? (
                        <input type="number" value={editKm} onChange={(e) => setEditKm(e.target.value)} className="w-20 rounded border bg-background px-1 py-0.5 text-right text-sm" />
                      ) : t.km}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {editingTripId === t.id ? (
                        <input type="number" step="0.1" value={editL100} onChange={(e) => setEditL100(e.target.value)} placeholder={t.avg_l_100km.toFixed(1)} className="w-20 rounded border bg-background px-1 py-0.5 text-right text-sm" />
                      ) : t.l_100km_override != null ? (
                        <Badge variant="secondary">{t.l_100km_override}</Badge>
                      ) : (
                        t.avg_l_100km.toFixed(1)
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {editingTripId === t.id ? (
                          <Button variant="ghost" size="icon" title="Opslaan" onClick={() => saveEdit(t.id)}>
                            <Check className="h-3.5 w-3.5 text-green-600" />
                          </Button>
                        ) : (
                          <Button variant="ghost" size="icon" title="Bewerk rit (binnen 1 uur)" onClick={() => startEdit(t)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Verwijder rit (binnen 1 uur)"
                          onClick={() => deleteTrip(t.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {myTrips.length === 0 && (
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
              <Droplets className="h-4 w-4 text-sky-600 dark:text-sky-400" />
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
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredFillings
                  .filter((f) => f.person_id === me.person.id)
                  .slice(0, 10)
                  .map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="tabular-nums">{f.date.slice(0, 10)}</TableCell>
                      <TableCell>{f.car_name}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {editingFillingId === f.id ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editLiters}
                            onChange={(e) => setEditLiters(e.target.value)}
                            className="w-20 rounded border bg-background px-1 py-0.5 text-right text-sm"
                          />
                        ) : (
                          f.liters.toFixed(2)
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {editingFillingId === f.id ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Opslaan"
                              onClick={() => saveFilling(f.id)}
                            >
                              <Check className="h-3.5 w-3.5 text-green-600" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Bewerk tankbeurt (binnen 1 uur)"
                              onClick={() => {
                                setEditingFillingId(f.id)
                                setEditLiters(String(f.liters))
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Verwijder tankbeurt (binnen 1 uur)"
                            onClick={() => deleteFilling(f.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                {filteredFillings.filter((f) => f.person_id === me.person.id).length === 0 && (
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
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PlusCircle } from 'lucide-react'
import type { Car } from '@/api/types'
import { ALL_CARS } from '@/components/app/use-car-filter'
import { notifyDataChange } from '@/hooks/use-data-refresh'
import { todayInAppTz } from '@/lib/utils'

interface TripFormProps {
  cars: Car[]
  /** Auto uit de gedeelde filter; bij 'all' = eerste auto. */
  filterCarId: string
  onSaved: () => void
}

/** Rit-formulier: geen "wie"-veld (altijd ingelogde persoon), geen auto-keuze
 *  meer — de auto volgt de filter pills boven de view. Datum default vandaag. */
export function TripForm({ cars, filterCarId, onSaved }: TripFormProps) {
  const allCars = filterCarId === ALL_CARS
  const carId = allCars ? '' : filterCarId
  const [date, setDate] = useState(todayInAppTz())
  const [km, setKm] = useState('')
  const [override, setOverride] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (allCars) return // bij 'Alle auto's' is niet duidelijk welke auto — form is geblokkeerd
    if (!carId || !km) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          car_id: Number(carId),
          date,
          km: Number(km),
          l_100km_override: override === '' ? null : Number(override),
        }),
      })
      if (!res.ok) throw new Error((await res.json()).error || String(res.status))
      setMsg({ ok: true, text: 'Rit opgeslagen' })
      setKm('')
      setOverride('')
      notifyDataChange()
      onSaved()
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
    }
  }

  const selCar = cars.find((c) => String(c.id) === carId)

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <PlusCircle className="h-4 w-4 text-primary" />
          Rit toevoegen
        </CardTitle>
      </CardHeader>
      <CardContent>
        {allCars && (
          <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
            Kies eerst een specifieke auto hierboven voordat je een rit toevoegt.
          </p>
        )}
        <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4 [&>*]:min-w-0">
          <div className="space-y-1.5">
            <Label>Auto</Label>
            <div className="flex h-9 items-center rounded-md border border-input bg-muted/50 px-3 text-sm text-muted-foreground">
              {allCars ? '— kies een auto —' : selCar ? selCar.name : '—'}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tf-date">Datum</Label>
            <Input id="tf-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={allCars} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tf-km">KM</Label>
            <Input
              id="tf-km"
              type="number"
              min="0"
              step="0.1"
              placeholder="bijv. 100"
              value={km}
              onChange={(e) => setKm(e.target.value)}
              required
              disabled={allCars}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tf-override">L/100km</Label>
            <Input
              id="tf-override"
              type="number"
              min="0"
              step="0.1"
              placeholder={selCar ? `${selCar.avg_l_100km.toFixed(1)} (auto gem.)` : 'auto gem.'}
              value={override}
              onChange={(e) => setOverride(e.target.value)}
              disabled={allCars}
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={busy || !km || !carId || allCars}>
              {busy ? 'Bezig…' : allCars ? 'Kies eerst een auto' : 'Opslaan'}
            </Button>
          </div>
          {msg && (
            <p className={`col-span-full text-sm ${msg.ok ? 'text-primary' : 'text-destructive'}`}>{msg.text}</p>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
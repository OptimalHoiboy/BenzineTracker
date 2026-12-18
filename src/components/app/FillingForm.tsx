import { useState } from 'react'
import { api } from '@/api/client'
import type { Car } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Droplets } from 'lucide-react'
import { ALL_CARS } from '@/components/app/use-car-filter'
import { notifyDataChange } from '@/hooks/use-data-refresh'
import { todayInAppTz } from '@/lib/utils'

interface FillingFormProps {
  cars: Car[]
  /** Auto uit de gedeelde filter; bij 'all' = eerste auto. */
  filterCarId: string
  onSaved: () => void
}

/** Eenvoudige tankbeurt-invoer: liters + datum. De auto volgt de filter pills. */
export function FillingForm({ cars, filterCarId, onSaved }: FillingFormProps) {
  const allCars = filterCarId === ALL_CARS
  const carId = allCars ? '' : filterCarId
  const [date, setDate] = useState(todayInAppTz())
  const [liters, setLiters] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (allCars) return // bij 'Alle auto's' is niet duidelijk welke auto — form is geblokkeerd
    if (!carId || !liters) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await api.post<{ id: number; saldo_liters: number }>('/api/fillings', {
        car_id: Number(carId),
        date,
        liters: Number(liters),
      })
      setMsg({ ok: true, text: `Tankbeurt opgeslagen — saldo nu ${res.saldo_liters.toFixed(2)} L` })
      setLiters('')
      notifyDataChange()
      onSaved()
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Droplets className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          Tankbeurt
        </CardTitle>
      </CardHeader>
      <CardContent>
        {allCars && (
          <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
            Kies eerst een specifieke auto hierboven voordat je een tankbeurt invoert.
          </p>
        )}
        <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4 [&>*]:min-w-0">
          <div className="space-y-1.5">
            <Label>Auto</Label>
            <div className="flex h-9 items-center rounded-md border border-input bg-muted/50 px-3 text-sm text-muted-foreground">
              {allCars ? '— kies een auto —' : cars.find((c) => String(c.id) === carId)?.name ?? '—'}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filling-date">Datum</Label>
            <Input id="filling-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={allCars} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filling-liters">Liters</Label>
            <Input
              id="filling-liters"
              type="number"
              min="0"
              step="0.1"
              placeholder="bijv. 42.5"
              value={liters}
              onChange={(e) => setLiters(e.target.value)}
              required
              disabled={allCars}
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={busy || !carId || !liters || allCars}>
              {busy ? 'Bezig…' : allCars ? 'Kies eerst een auto' : 'Opslaan'}
            </Button>
          </div>
          {msg && (
            <p className={`col-span-2 text-sm md:col-span-4 ${msg.ok ? 'text-primary' : 'text-destructive'}`}>
              {msg.text}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
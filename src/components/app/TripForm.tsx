import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PlusCircle } from 'lucide-react'
import type { Car } from '@/api/types'

const LAST_CAR_KEY = '***'

interface TripFormProps {
  cars: Car[]
  persons: { id: number; name: string }[]
  defaultPersonId: number
  onSaved: () => void
}

export function TripForm({ cars, persons, defaultPersonId, onSaved }: TripFormProps) {
  const [personId, setPersonId] = useState<number>(defaultPersonId)
  const [carId, setCarId] = useState<string>(
    String(Number(localStorage.getItem(LAST_CAR_KEY)) || cars[0]?.id || ''),
  )
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [km, setKm] = useState('')
  const [override, setOverride] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const selectCar = (v: string) => {
    setCarId(v)
    localStorage.setItem(LAST_CAR_KEY, v)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!carId || !km) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          person_id: personId,
          car_id: Number(carId),
          date,
          km: Number(km),
          l_100km_override: override === '' ? null : Number(override),
        }),
      })
      if (!res.ok) throw new Error((await res.json()).error || String(res.status))
      const data = await res.json()
      setMsg({ ok: true, text: `Rit opgeslagen — saldo nu ${data.saldo_liters.toFixed(2)} L` })
      setKm('')
      setOverride('')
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
        <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <div className="space-y-1.5">
            <Label htmlFor="tf-person">Wie</Label>
            <Select value={String(personId)} onValueChange={(v) => setPersonId(Number(v))}>
              <SelectTrigger id="tf-person">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {persons.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Auto</Label>
            <Select value={carId} onValueChange={selectCar}>
              <SelectTrigger>
                <SelectValue placeholder="Kies auto" />
              </SelectTrigger>
              <SelectContent>
                {cars.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tf-date">Datum</Label>
            <Input id="tf-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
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
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={busy || !km || !carId}>
              {busy ? 'Bezig…' : 'Opslaan'}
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
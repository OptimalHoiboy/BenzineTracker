import { useState } from 'react'
import { api } from '@/api/client'
import type { Car, MeResponse } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Droplets } from 'lucide-react'

const LAST_CAR_KEY = '***'

interface FillingFormProps {
  cars: Car[]
  me: MeResponse
  onSaved: () => void
}

/** Eenvoudige tankbeurt-invoer: liters + auto + datum. */
export function FillingForm({ cars, me, onSaved }: FillingFormProps) {
  const [carId, setCarId] = useState<string>(
    String(Number(localStorage.getItem(LAST_CAR_KEY)) || cars[0]?.id || ''),
  )
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [liters, setLiters] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const selectCar = (v: string) => {
    setCarId(v)
    localStorage.setItem(LAST_CAR_KEY, v)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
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
        <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4">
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
            <Label htmlFor="filling-date">Datum</Label>
            <Input id="filling-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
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
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={busy || !carId || !liters}>
              {busy ? 'Bezig…' : 'Opslaan'}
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
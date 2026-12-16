import { useState } from 'react'
import { api } from '@/api/client'
import type { Car } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CalendarRange } from 'lucide-react'

interface ReservationFormProps {
  cars: Car[]
  onSaved: () => void
}

/** Mirrors the TripForm layout. Times are optional: leave empty for a whole-day booking. */
export function ReservationForm({ cars, onSaved }: ReservationFormProps) {
  const [carId, setCarId] = useState(String(cars[0]?.id ?? ''))
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10))
  const [end, setEnd] = useState(new Date().toISOString().slice(0, 10))
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const sameDay = start === end

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!carId) return
    setBusy(true)
    setMsg(null)
    try {
      await api.post('/api/reservations', {
        car_id: Number(carId),
        date_start: start,
        date_end: end,
        start_time: startTime || null,
        end_time: endTime || null,
        note: note || null,
      })
      setMsg({ ok: true, text: 'Reservering opgeslagen.' })
      setNote('')
      setStartTime('')
      setEndTime('')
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
          <CalendarRange className="h-4 w-4 text-primary" />
          Reservering maken
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Auto</Label>
            <Select value={carId} onValueChange={setCarId}>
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
            <Label>Vanaf</Label>
            <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>T/m</Label>
            <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label>Van {sameDay ? '' : '(hele dag)'}</Label>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={!sameDay} />
            </div>
            <div className="space-y-1.5">
              <Label>T/m {sameDay ? '' : '(hele dag)'}</Label>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} disabled={!sameDay} />
            </div>
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label>Notitie</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optioneel" />
          </div>
          <div className="col-span-2 flex items-end md:col-span-2">
            <Button type="submit" className="w-full" disabled={busy || !carId}>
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
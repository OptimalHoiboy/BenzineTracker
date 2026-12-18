import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Fuel } from 'lucide-react'
import { cn } from '@/lib/utils'
import { todayInAppTz } from '@/lib/utils'

interface QrData {
  person_name: string
  saldo_liters: number
  cars: { id: number; name: string; avg_l_100km: number }[]
  trips_recent: { id: number; car_name: string; date: string; km: number }[]
}

export function QrPage() {
  const { token } = useParams<{ token: string }>()
  const [data, setData] = useState<QrData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [carId, setCarId] = useState('')
  const [date, setDate] = useState(todayInAppTz())
  const [km, setKm] = useState('')
  const [override, setOverride] = useState('')
  const [liters, setLiters] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/qr/${token}`)
      if (!res.ok) throw new Error((await res.json()).error || String(res.status))
      setData(await res.json())
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  if (err) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-sm text-destructive">{err}</p>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-sm text-muted-foreground">Laden…</p>
      </div>
    )
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!carId) return
    setBusy(true)
    setMsg(null)
    try {
      const isTrip = km !== ''
      const body = isTrip
        ? {
            car_id: Number(carId),
            date,
            km: Number(km),
            // Only send the override when it parses to a positive number.
            ...(override !== '' && Number(override) > 0 ? { l_100km_override: Number(override) } : {}),
          }
        : { car_id: Number(carId), date, liters: Number(liters) }
      const res = await fetch(`/api/qr/${token}/${isTrip ? 'trips' : 'fillings'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error((await res.json()).error || String(res.status))
      const d = await res.json()
      setMsg({ ok: true, text: `Opgeslagen — saldo nu ${d.saldo_liters.toFixed(2)} L` })
      setKm('')
      setOverride('')
      setLiters('')
      load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto grid max-w-lg gap-4 p-4">
      <header className="flex items-center gap-2 py-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
          <Fuel className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-lg font-bold leading-tight">BenzineTracker</h1>
          <p className="text-xs text-muted-foreground">{data.person_name}</p>
        </div>
      </header>

      <Card>
        <CardContent className="pt-6">
          <div className="text-sm font-medium text-muted-foreground">Saldo</div>
          <div className={cn('text-4xl font-bold tabular-nums', data.saldo_liters < 0 ? 'text-destructive' : 'text-primary')}>
            {data.saldo_liters >= 0 ? '+' : ''}
            {data.saldo_liters.toFixed(2)} <span className="text-lg font-medium text-muted-foreground">L</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Rit of tankbeurt</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label>Auto</Label>
              <Select value={carId} onValueChange={setCarId}>
                <SelectTrigger>
                  <SelectValue placeholder="Kies auto" />
                </SelectTrigger>
                <SelectContent>
                  {data.cars.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qr-date">Datum</Label>
              <Input id="qr-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qr-km">KM (rit)</Label>
              <Input id="qr-km" type="number" min="0" step="0.1" placeholder="rit" value={km} onChange={(e) => setKm(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qr-override">l/100km (optioneel)</Label>
              <Input
                id="qr-override"
                type="number"
                min="0"
                step="0.1"
                placeholder="bijv. 6.5"
                value={override}
                onChange={(e) => setOverride(e.target.value)}
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="qr-liters">Liters (tank)</Label>
              <Input id="qr-liters" type="number" min="0" step="0.1" placeholder="tank" value={liters} onChange={(e) => setLiters(e.target.value)} />
            </div>
            <Button type="submit" className="col-span-2" disabled={busy || !carId || (km === '' && liters === '')}>
              {busy ? 'Bezig…' : 'Opslaan'}
            </Button>
            {msg && (
              <p className={cn('col-span-2 text-sm', msg.ok ? 'text-primary' : 'text-destructive')}>{msg.text}</p>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Laatste ritten</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Auto</TableHead>
                <TableHead className="text-right">KM</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.trips_recent.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="tabular-nums">{t.date.slice(0, 10)}</TableCell>
                  <TableCell>{t.car_name}</TableCell>
                  <TableCell className="text-right tabular-nums">{t.km}</TableCell>
                </TableRow>
              ))}
              {data.trips_recent.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                    Nog geen ritten.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

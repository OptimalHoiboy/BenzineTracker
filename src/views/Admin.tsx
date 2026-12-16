import { useCallback, useEffect, useState } from 'react'
import { api } from '@/api/client'
import type { AuditEntry, Car, MeResponse, Person, Reservation } from '@/api/types'
import { copyText } from '@/lib/clipboard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CarFront, Download, Pencil, QrCode, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react'

export function Admin({ me }: { me: MeResponse }) {
  const [persons, setPersons] = useState<Person[]>([])
  const [cars, setCars] = useState<Car[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [qrDialog, setQrDialog] = useState<{ name: string; url: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [editCar, setEditCar] = useState<{ id: number | null; name: string; avg: string } | null>(null)
  const [editRes, setEditRes] = useState<Reservation | null>(null)

  const load = useCallback(async () => {
    try {
      const [p, c, r, a] = await Promise.all([
        api.get<Person[]>('/api/persons'),
        api.get<Car[]>('/api/cars'),
        api.get<Reservation[]>('/api/reservations'),
        api.get<AuditEntry[]>('/api/admin/audit?limit=50'),
      ])
      setPersons(p)
      setCars(c)
      setReservations(r)
      setAudit(a)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (!me.person.is_admin) {
    return <p className="text-sm text-muted-foreground">Alleen voor admins.</p>
  }
  if (err) return <p className="text-sm text-destructive">{err}</p>

  const toggleAdmin = async (p: Person) => {
    try {
      await api.patch(`/api/persons/${p.id}`, { is_admin: !p.is_admin })
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const regenToken = async (p: Person) => {
    try {
      const res = await api.post<{ qr_url: string }>(`/api/admin/persons/${p.id}/token`)
      setQrDialog({ name: p.name, url: `${window.location.origin}${res.qr_url}` })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const saveCar = async () => {
    if (!editCar) return
    try {
      if (editCar.id === null) {
        await api.post('/api/cars', { name: editCar.name, avg_l_100km: Number(editCar.avg) })
      } else {
        await api.patch(`/api/cars/${editCar.id}`, { name: editCar.name, avg_l_100km: Number(editCar.avg) })
      }
      setEditCar(null)
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const deleteCar = async (c: Car) => {
    if (!window.confirm(`Auto "${c.name}" verwijderen?`)) return
    try {
      await api.del(`/api/cars/${c.id}`)
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const copyUrl = async () => {
    if (!qrDialog) return
    const ok = await copyText(qrDialog.url)
    setCopied(ok)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Gebruikers</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Naam</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead className="text-right">Acties</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {persons.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>
                    {p.is_admin ? <Badge>admin</Badge> : <Badge variant="secondary">gebruiker</Badge>}
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button variant="outline" size="sm" onClick={() => toggleAdmin(p)}>
                      {p.is_admin ? (
                        <><ShieldOff className="h-3.5 w-3.5" /> Maken</>
                      ) : (
                        <><ShieldCheck className="h-3.5 w-3.5" /> Admin</>
                      )}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => regenToken(p)}>
                      <QrCode className="h-3.5 w-3.5" /> QR
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CarFront className="h-4 w-4 text-primary" /> Auto's
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => setEditCar({ id: null, name: '', avg: '7' })}>
            Auto toevoegen
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Naam</TableHead>
                <TableHead className="text-right">Gem. verbruik</TableHead>
                <TableHead className="text-right">Acties</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cars.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.avg_l_100km.toFixed(1)} L/100km</TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditCar({ id: c.id, name: c.name, avg: String(c.avg_l_100km) })}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Wijzig
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => deleteCar(c)}>
                      <Trash2 className="h-3.5 w-3.5" /> Verwijder
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {cars.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                    Nog geen auto's.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Reserveringen (van wie dan ook)</CardTitle>
        </CardHeader>
        <CardContent>
          {reservations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Geen reserveringen.</p>
          ) : (
            <div className="grid gap-2">
              {reservations.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                  <div>
                    <span className="font-medium">{r.car_name}</span>
                    <span className="text-muted-foreground"> · {r.person_name}</span>
                    {r.note && <span className="text-muted-foreground"> · {r.note}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="tabular-nums">
                      {r.start_time
                        ? `${r.date_start.slice(0, 10)} ${r.start_time}${r.end_time ? `–${r.end_time}` : ''}`
                        : `${r.date_start.slice(0, 10)} → ${r.date_end.slice(0, 10)}`}
                    </Badge>
                    <Button variant="outline" size="sm" onClick={() => setEditRes(r)}>
                      <Pencil className="h-3.5 w-3.5" /> Wijzig
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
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
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Audit log</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tijd</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Actie</TableHead>
                <TableHead>Detail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audit.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {a.at.replace('T', ' ').slice(0, 19)}
                  </TableCell>
                  <TableCell>{a.actor ?? '—'}</TableCell>
                  <TableCell><Badge variant="outline">{a.action}</Badge></TableCell>
                  <TableCell className="max-w-64 truncate text-muted-foreground">{a.detail}</TableCell>
                </TableRow>
              ))}
              {audit.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                    Nog geen activiteiten.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button variant="outline" asChild>
          <a href="/api/admin/export?format=csv"><Download className="h-4 w-4" /> Export CSV</a>
        </Button>
        <Button variant="outline" asChild>
          <a href="/api/admin/export?format=json"><Download className="h-4 w-4" /> Export JSON</a>
        </Button>
      </div>

      {/* QR dialog — full QR image + working copy */}
      <Dialog open={qrDialog !== null} onOpenChange={(o) => !o && setQrDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>QR-code van {qrDialog?.name}</DialogTitle>
            <DialogDescription>
              Bij opnieuw genereren komt de oude link te vervallen.
            </DialogDescription>
          </DialogHeader>
          <QrImage url={qrDialog?.url ?? ''} />
          <div className="flex gap-2">
            <Input readOnly value={qrDialog?.url ?? ''} className="text-xs" onFocus={(e) => e.target.select()} />
            <Button size="sm" variant="outline" onClick={copyUrl}>
              {copied ? 'Gekopieerd!' : 'Kopieer'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Car add/edit dialog */}
      <Dialog open={editCar !== null} onOpenChange={(o) => !o && setEditCar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editCar?.id === null ? 'Auto toevoegen' : 'Auto wijzigen'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label>Naam</Label>
              <Input value={editCar?.name ?? ''} onChange={(e) => setEditCar((c) => c && { ...c, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Gemiddeld verbruik (L/100km)</Label>
              <Input
                type="number"
                min="0"
                step="0.1"
                value={editCar?.avg ?? ''}
                onChange={(e) => setEditCar((c) => c && { ...c, avg: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditCar(null)}>Annuleer</Button>
              <Button onClick={saveCar} disabled={!editCar?.name || !(Number(editCar?.avg) > 0)}>Opslaan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reservation edit (admin: anyone's) */}
      <ReservationEditDialog reservation={editRes} cars={cars} onClose={() => setEditRes(null)} onSaved={load} />
    </div>
  )
}

function QrImage({ url }: { url: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!url) return
    import('qrcode')
      .then((QRCode) => QRCode.toDataURL(url, { width: 1024, margin: 0, errorCorrectionLevel: 'M' }))
      .then((d: string) => setDataUrl(d))
      .catch(() => setDataUrl(null))
  }, [url])
  if (!dataUrl) {
    return (
      <div className="mx-auto flex h-64 w-64 items-center justify-center rounded bg-muted text-sm text-muted-foreground">
        Genereren…
      </div>
    )
  }
  return (
    <div className="mx-auto w-full max-w-64 rounded border border-border bg-white p-2">
      <img src={dataUrl} alt="QR-code" className="h-auto w-full [image-rendering:pixelated]" />
    </div>
  )
}

function ReservationEditDialog({
  reservation,
  cars,
  onClose,
  onSaved,
}: {
  reservation: Reservation | null
  cars: Car[]
  onClose: () => void
  onSaved: () => void
}) {
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [carId, setCarId] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (reservation) {
      setStart(reservation.date_start.slice(0, 10))
      setEnd(reservation.date_end.slice(0, 10))
      setStartTime(reservation.start_time ?? '')
      setEndTime(reservation.end_time ?? '')
      setCarId(String(reservation.car_id))
      setNote(reservation.note ?? '')
      setErr(null)
    }
  }, [reservation])

  const sameDay = start === end

  const save = async () => {
    if (!reservation) return
    try {
      await api.patch(`/api/reservations/${reservation.id}`, {
        car_id: Number(carId),
        date_start: start,
        date_end: end,
        start_time: startTime || null,
        end_time: endTime || null,
        note: note || null,
      })
      onClose()
      onSaved()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <Dialog open={reservation !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reservering wijzigen</DialogTitle>
          {reservation && (
            <DialogDescription>
              {reservation.car_name} · {reservation.person_name}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label>Auto</Label>
            <Input value={cars.find((c) => String(c.id) === carId)?.name ?? ''} readOnly disabled />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Vanaf</Label>
              <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>T/m</Label>
              <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Van {sameDay ? '' : '(hele dag)'}</Label>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={!sameDay} />
            </div>
            <div className="space-y-1.5">
              <Label>T/m {sameDay ? '' : '(hele dag)'}</Label>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} disabled={!sameDay} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Notitie</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Annuleer</Button>
            <Button onClick={save}>Opslaan</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
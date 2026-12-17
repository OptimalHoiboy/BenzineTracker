import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '@/api/client'
import type { Filling, MeResponse, Person, Trip } from '@/api/types'
import { copyText } from '@/lib/clipboard'
import { personCarSaldo, personSaldo, tripLiters } from '@/lib/saldo'
import { CarFilter } from '@/components/app/CarFilter'
import { ALL_CARS, useCarFilter } from '@/components/app/use-car-filter'
import { useDataRefresh } from '@/hooks/use-data-refresh'
import { usePinnedPersons } from '@/hooks/use-pinned'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Pin, PinOff, QrCode, ShieldCheck, ShieldOff, Trash2, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  me: MeResponse
}

/** Per-person summary used on this page and to fill the dashboard pins. */
export interface PersonSummary {
  person: Person
  saldo: number
  /** Saldo per auto (alleen bij filter 'all'; leeg bij een filtersel). */
  perCar: { name: string; liters: number }[]
  avg_consumption: number | null
  last_trip: string | null
  trips: number
}

export function buildSummaries(persons: Person[], trips: Trip[], fillings: Filling[], carFilter: string, carIds: number[], carNames: Map<number, string>): PersonSummary[] {
  return persons.map((p) => {
    const pTrips = carFilter === ALL_CARS ? trips.filter((t) => t.person_id === p.id) : trips.filter((t) => t.person_id === p.id && String(t.car_id) === carFilter)
    const liters = pTrips.reduce((s, t) => s + tripLiters(t), 0)
    const km = pTrips.reduce((s, t) => s + t.km, 0)
    const last = pTrips.length > 0 ? pTrips.map((t) => t.date).sort().pop() ?? null : null
    return {
      person: p,
      saldo: carFilter === ALL_CARS
        ? carIds.reduce((s, cid) => s + personCarSaldo(trips, fillings, p.id, cid), 0)
        : personCarSaldo(trips, fillings, p.id, Number(carFilter)),
      perCar: carFilter === ALL_CARS
        ? carIds.map((cid) => ({ name: carNames.get(cid) ?? `Auto ${cid}`, liters: personCarSaldo(trips, fillings, p.id, cid) }))
        : [],
      avg_consumption: km > 0 ? (liters / km) * 100 : null,
      last_trip: last,
      trips: pTrips.length,
    }
  })
}

export function People({ me }: Props) {
  const [summaries, setSummaries] = useState<PersonSummary[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const { isPinned, toggle } = usePinnedPersons()
  const [carFilter, setCarFilter] = useCarFilter()
  const carIds = me.cars.map((c) => c.id)
  const carNames = new Map(me.cars.map((c) => [c.id, c.name]))
  const [qrDialog, setQrDialog] = useState<{ name: string; url: string } | null>(null)
  const [copied, setCopied] = useState(false)
  // Actieve QR-tokens per persoon (null/ontbreekt = geen actieve QR)
  const [activeTokens, setActiveTokens] = useState<Record<number, string | null>>({})

  const load = useCallback(async () => {
    try {
      const [persons, trips, fillings] = await Promise.all([
        api.get<Person[]>('/api/persons'),
        api.get<Trip[]>('/api/trips?limit=1000'),
        api.get<Filling[]>('/api/fillings?limit=1000'),
      ])
      setSummaries(buildSummaries(persons, trips, fillings, carFilter, carIds, carNames))
      if (me.person.is_admin) {
        // Token-status ophalen zodat Maak/Show/Intrekken direct de juiste state hebben.
        const tokens = await Promise.all(
          persons.map((p) => api.get<{ token: string | null }>(`/api/admin/persons/${p.id}/token`)),
        )
        setActiveTokens(Object.fromEntries(persons.map((p, i) => [p.id, tokens[i].token])))
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [me.person.is_admin, carFilter])

  useEffect(() => {
    load()
  }, [load])
  // Elke data-wijziging (rit/tankbeurt op Dashboard) laadt deze overzicht direct her in.
  useDataRefresh(load)

  if (err) return <p className="text-sm text-destructive">{err}</p>
  if (!summaries) return <p className="text-sm text-muted-foreground">Laden…</p>

  const isAdmin = me.person.is_admin

  const toggleAdmin = async (p: Person) => {
    try {
      await api.patch(`/api/persons/${p.id}`, { is_admin: !p.is_admin })
      await load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const openQr = async (p: Person) => {
    try {
      const res = await api.get<{ token: string | null }>(`/api/admin/persons/${p.id}/token`)
      setActiveTokens((prev) => ({ ...prev, [p.id]: res.token }))
      if (!res.token) {
        // Geen actieve QR: maak er een aan.
        const fresh = await api.post<{ qr_url: string }>(`/api/admin/persons/${p.id}/token`)
        setActiveTokens((prev) => ({ ...prev, [p.id]: fresh.qr_url.split('/').pop() ?? null }))
        setQrDialog({ name: p.name, url: `${window.location.origin}${fresh.qr_url}` })
        return
      }
      setQrDialog({ name: p.name, url: `${window.location.origin}/qr/${res.token}` })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  // Alleen een bestaande token tonen (geen nieuwe genereren)
  const showQr = async (p: Person) => {
    try {
      const res = await api.get<{ token: string | null }>(`/api/admin/persons/${p.id}/token`)
      setActiveTokens((prev) => ({ ...prev, [p.id]: res.token }))
      if (!res.token) {
        setErr('Geen actieve QR-code voor deze gebruiker.')
        return
      }
      setQrDialog({ name: p.name, url: `${window.location.origin}/qr/${res.token}` })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const revokeQr = async (p: Person) => {
    try {
      await api.del(`/api/admin/persons/${p.id}/token`)
      setActiveTokens((prev) => ({ ...prev, [p.id]: null }))
      setQrDialog(null)
      setErr(null)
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

  /** De actieknoppen per persoon — gedeeld door de tabel (desktop) en de mobiel-kaarten. */
  const actionButtons = (s: PersonSummary) => (
    <>
      <Button
        variant={isPinned(s.person.id) ? 'default' : 'outline'}
        size="sm"
        disabled={s.person.id === me.person.id}
        title={s.person.id === me.person.id ? 'Je kunt jezelf niet pinnen' : isPinned(s.person.id) ? 'Verwijder pin' : 'Pin op dashboard'}
        onClick={() => toggle(s.person.id)}
      >
        {s.person.id === me.person.id ? (
          <Badge variant="outline">jij</Badge>
        ) : isPinned(s.person.id) ? (
          <><PinOff className="h-3.5 w-3.5" /> Gepind</>
        ) : (
          <><Pin className="h-3.5 w-3.5" /> Pin</>
        )}
      </Button>
      {isAdmin && (
        <>
          <Button variant="outline" size="sm" onClick={() => toggleAdmin(s.person)}>
            {s.person.is_admin ? (
              <><ShieldOff className="h-3.5 w-3.5" /> Maken</>
            ) : (
              <><ShieldCheck className="h-3.5 w-3.5" /> Admin</>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!!activeTokens[s.person.id]}
            title={activeTokens[s.person.id] ? 'Er is al een actieve QR-code — trek die eerst in om een nieuwe te maken' : 'Maak een QR-code'}
            onClick={() => openQr(s.person)}
          >
            <QrCode className="h-3.5 w-3.5" /> Maak QR
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!activeTokens[s.person.id]}
            title={activeTokens[s.person.id] ? 'Toon de actieve QR-code' : 'Geen actieve QR-code'}
            onClick={() => showQr(s.person)}
          >
            Show QR
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={!activeTokens[s.person.id]}
            title={activeTokens[s.person.id] ? 'Trek de QR-code in' : 'Geen actieve QR-code'}
            onClick={() => revokeQr(s.person)}
          >
            <Trash2 className="h-3.5 w-3.5" /> Intrekken
          </Button>
        </>
      )}
    </>
  )

  return (
    <div className="grid gap-4">
      <CarFilter cars={me.cars} selected={carFilter} onChange={setCarFilter} />
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            Gebruikers
            <span className="text-xs font-normal text-muted-foreground">
              pin max. 5 → verschijnen op je dashboard
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Naam</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead className="text-right">Gem. verbruik</TableHead>
                <TableHead className="text-right">Ritten</TableHead>
                <TableHead>Laatste rit</TableHead>
                <TableHead className="text-right">Acties</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summaries.map((s) => (
                <TableRow key={s.person.id}>
                  <TableCell className="font-medium">
                    {s.person.name}
                    {s.person.id === me.person.id && (
                      <Badge variant="outline" className="ml-2">jij</Badge>
                    )}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right font-medium tabular-nums',
                      s.saldo < 0 ? 'text-destructive' : 'text-primary',
                    )}
                  >
                    <span className="whitespace-nowrap">
                      {s.saldo >= 0 ? '+' : ''}
                      {s.saldo.toFixed(2)} L
                    </span>
                    {s.perCar.length > 1 && (
                      <div className="mt-0.5 space-y-0.5 text-xs font-normal text-muted-foreground">
                        {s.perCar.map((b) => (
                          <div key={b.name} className="whitespace-nowrap">
                            {b.name}:{' '}
                            <span className={b.liters < 0 ? 'text-destructive' : 'text-primary'}>
                              {b.liters >= 0 ? '+' : ''}
                              {b.liters.toFixed(2)} L
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {s.avg_consumption != null ? `${s.avg_consumption.toFixed(1)} L/100km` : '—'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">{s.trips}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {s.last_trip ? s.last_trip.slice(0, 10) : '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-1">{actionButtons(s)}</div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

          {/* Mobiel: gebruikers als kaarten i.p.v. een brede tabel */}
          <div className="grid gap-3 sm:hidden">
            {summaries.map((s) => (
              <div key={s.person.id} className="rounded-lg border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 font-medium">
                    <span className="truncate">{s.person.name}</span>
                    {s.person.id === me.person.id && (
                      <Badge variant="outline">jij</Badge>
                    )}
                  </div>
                  <div className={cn('shrink-0 whitespace-nowrap font-medium tabular-nums', s.saldo < 0 ? 'text-destructive' : 'text-primary')}>
                    {s.saldo >= 0 ? '+' : ''}
                    {s.saldo.toFixed(2)} L
                  </div>
                </div>
                {s.perCar.length > 1 && (
                  <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {s.perCar.map((b) => (
                      <div key={b.name}>
                        {b.name}:{' '}
                        <span className={b.liters < 0 ? 'text-destructive' : 'text-primary'}>
                          {b.liters >= 0 ? '+' : ''}
                          {b.liters.toFixed(2)} L
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-1 text-xs text-muted-foreground">
                  {s.avg_consumption != null ? `${s.avg_consumption.toFixed(1)} L/100km` : '—'}
                  {' · '}
                  {s.trips} {s.trips === 1 ? 'rit' : 'ritten'}
                  {' · laatste: '}
                  {s.last_trip ? s.last_trip.slice(0, 10) : '—'}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">{actionButtons(s)}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {qrDialog && (
        <QrDialog
          title={`QR-code van ${qrDialog.name}`}
          url={qrDialog.url}
          copied={copied}
          onCopy={copyUrl}
          onRevoke={() => {
            const p = summaries.find((s) => s.person.name === qrDialog.name)
            if (p) revokeQr(p.person)
          }}
          onClose={() => setQrDialog(null)}
        />
      )}
    </div>
  )
}

interface QrDialogProps {
  title: string
  url: string
  copied: boolean
  onCopy: () => void
  onRevoke: () => void
  onClose: () => void
}

function QrDialog({ title, url, copied, onCopy, onRevoke, onClose }: QrDialogProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    import('qrcode')
      .then((QRCode) => QRCode.toDataURL(url, { width: 1024, margin: 0, errorCorrectionLevel: 'M' }))
      .then((d: string) => { if (!cancelled) setDataUrl(d) })
      .catch(() => setDataUrl(null))
    return () => {
      cancelled = true
    }
  }, [url])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-black/80 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border bg-background p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2 className="text-base font-semibold">{title}</h2>
        {dataUrl ? (
          <div className="mx-auto w-full max-w-64 rounded border border-border bg-white p-2">
            <img src={dataUrl} alt={`QR-code voor ${title}`} className="h-auto w-full [image-rendering:pixelated]" />
          </div>
        ) : (
          <div className="mx-auto flex h-64 w-64 items-center justify-center rounded bg-muted text-sm text-muted-foreground">
            Genereren…
          </div>
        )}
        <div className="grid gap-2">
          <Label className="text-xs text-muted-foreground">Link</Label>
          <div className="flex gap-2">
            <Input readOnly value={url} className="text-xs" onFocus={(e) => e.target.select()} />
            <Button size="sm" variant="outline" onClick={onCopy}>
              {copied ? 'Gekopieerd!' : 'Kopieer'}
            </Button>
          </div>
          <div className="flex gap-2">
            {dataUrl && (
              <Button size="sm" variant="outline" asChild>
                <a href={dataUrl} download="qr-code.png">
                  Download PNG
                </a>
              </Button>
            )}
            <Button size="sm" variant="destructive" onClick={onRevoke}>
              <Trash2 className="h-3.5 w-3.5" /> QR intrekken
            </Button>
          </div>
        </div>
      </div>
    </div>
  ,
    document.body,
    'qr-dialog',
  )
}
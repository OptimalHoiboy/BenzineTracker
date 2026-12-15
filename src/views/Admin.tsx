import { useCallback, useEffect, useState } from 'react'
import { api } from '@/api/client'
import type { AuditEntry, MeResponse, Person } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Download, QrCode, ShieldCheck, ShieldOff } from 'lucide-react'

export function Admin({ me }: { me: MeResponse }) {
  const [persons, setPersons] = useState<Person[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [tokenDialog, setTokenDialog] = useState<{ name: string; url: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([
        api.get<Person[]>('/api/persons'),
        api.get<AuditEntry[]>('/api/admin/audit?limit=50'),
      ])
      setPersons(p)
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
      setTokenDialog({ name: p.name, url: `${window.location.origin}${res.qr_url}` })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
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
                    {p.is_admin ? (
                      <Badge>admin</Badge>
                    ) : (
                      <Badge variant="secondary">gebruiker</Badge>
                    )}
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

      <Dialog open={tokenDialog !== null} onOpenChange={(o) => !o && setTokenDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nieuwe QR-link</DialogTitle>
            <DialogDescription>
              Deze link geldt alleen voor {tokenDialog?.name}. De oude link is komen te vervallen.
            </DialogDescription>
          </DialogHeader>
          <code className="block break-all rounded-lg bg-muted p-3 text-xs">{tokenDialog?.url}</code>
          <Button onClick={() => tokenDialog && navigator.clipboard.writeText(tokenDialog.url)}>
            Kopiëren
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}

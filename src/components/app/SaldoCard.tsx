import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Fuel, Pin } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SaldoCardProps {
  name: string
  liters: number
  /** Optionele opsomming per auto, getoond onder het totale saldo. */
  breakdown?: { name: string; liters: number }[]
  highlight?: boolean
  /** True when this card shows another pinned person; the pin button removes the pin. */
  pinned?: boolean
  onPinToggle?: () => void
}

export function SaldoCard({ name, liters, breakdown, highlight, pinned, onPinToggle }: SaldoCardProps) {
  const neg = liters < 0
  return (
    <Card
      className={cn(
        'transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md',
        highlight &&
          'border-primary/40 bg-gradient-to-br from-accent via-accent/40 to-transparent shadow-sm shadow-primary/10',
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{name}</CardTitle>
        {onPinToggle ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onPinToggle}
            aria-label={pinned ? `Verwijder pin van ${name}` : `Pin ${name}`}
            title={pinned ? 'Verwijder pin' : 'Pin op dashboard'}
          >
            <Pin className={cn('h-4 w-4', pinned ? 'fill-primary text-primary' : 'text-muted-foreground')} />
          </Button>
        ) : (
          <Fuel className={cn('h-4 w-4', highlight ? 'text-primary' : 'text-muted-foreground')} />
        )}
      </CardHeader>
      <CardContent>
        <div className={cn('text-3xl font-bold tabular-nums tracking-tight', neg ? 'text-destructive' : 'text-primary')}>
          {liters >= 0 ? '+' : ''}
          {liters.toFixed(2)} <span className="text-base font-medium text-muted-foreground">L</span>
        </div>
        {breakdown && breakdown.length > 0 && (
          <div className="mt-2 space-y-0.5 border-t pt-2">
            {breakdown.map((b) => (
              <div key={b.name} className="flex items-baseline justify-between text-xs">
                <span className="truncate text-muted-foreground">{b.name}</span>
                <span className={cn('tabular-nums font-medium', b.liters < 0 ? 'text-destructive' : 'text-primary')}>
                  {b.liters >= 0 ? '+' : ''}
                  {b.liters.toFixed(2)} L
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
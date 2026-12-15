import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Fuel } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SaldoCardProps {
  name: string
  liters: number
  highlight?: boolean
}

export function SaldoCard({ name, liters, highlight }: SaldoCardProps) {
  const neg = liters < 0
  return (
    <Card className={cn(highlight && 'border-primary/40 bg-accent/40')}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{name}</CardTitle>
        <Fuel className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className={cn('text-3xl font-bold tabular-nums', neg ? 'text-destructive' : 'text-primary')}>
          {liters >= 0 ? '+' : ''}
          {liters.toFixed(2)} <span className="text-base font-medium text-muted-foreground">L</span>
        </div>
      </CardContent>
    </Card>
  )
}

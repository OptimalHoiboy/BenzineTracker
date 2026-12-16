import { cn } from '@/lib/utils'
import type { Car } from '@/api/types'
import { CarFront } from 'lucide-react'

const ALL = 'all'

interface CarFilterProps {
  cars: Car[]
  selected: string // 'all' of car id als string
  onChange: (v: string) => void
}

/** Pills-balk bovenaan het dashboard: Alle auto's + één pill per auto. */
export function CarFilter({ cars, selected, onChange }: CarFilterProps) {
  const pill = (value: string, label: string, active: boolean) => (
    <button
      key={value}
      type="button"
      onClick={() => onChange(value)}
      className={cn(
        'rounded-full border px-3 py-1 text-sm font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
      )}
    >
      {label}
    </button>
  )

  return (
    <div className="flex flex-wrap items-center gap-2">
      <CarFront className="h-4 w-4 text-muted-foreground" />
      {pill(ALL, 'Alle auto\u2019s', selected === ALL)}
      {cars.map((c) => pill(String(c.id), c.name, selected === String(c.id)))}
    </div>
  )
}

export { ALL as ALL_CARS }
import { cn } from '@/lib/utils'
import type { Car } from '@/api/types'
import { CarFront } from 'lucide-react'

const ALL = 'all'

interface CarFilterProps {
  cars: Car[]
  selected: string // 'all' of car id als string
  onChange: (v: string) => void
}

/** Pills-balk bovenaan de views: "Alle auto's" + één pill per auto. */
export function CarFilter({ cars, selected, onChange }: CarFilterProps) {
  const pill = (value: string, label: string, active: boolean) => (
    <button
      key={value}
      type="button"
      onClick={() => onChange(value)}
      title={label}
      className={cn(
        'max-w-full shrink rounded-full px-3 py-1 text-sm font-medium transition-colors',
        active
          ? 'bg-primary text-primary-foreground'
          : 'bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
      )}
    >
      <span className="block truncate">{label}</span>
    </button>
  )

  return (
    <div
      className="-mx-1 flex items-center gap-2 overflow-x-auto px-1"
      style={{ scrollPaddingInline: '0.5rem' }}
    >
      <CarFront className="h-4 w-4 shrink-0 text-muted-foreground" />
      {pill(ALL, 'Alle auto\u2019s', selected === ALL)}
      {cars.map((c) => pill(String(c.id), c.name, selected === String(c.id)))}
    </div>
  )
}

export { ALL as ALL_CARS }
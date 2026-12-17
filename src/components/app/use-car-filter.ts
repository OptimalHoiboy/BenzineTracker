import { useEffect, useState } from 'react'

const CAR_FILTER_KEY = '***'
export const ALL_CARS = 'all'

/** Gedeelde auto-filter-state (localStorage 'bt.carFilter') tussen views:
 *  Dashboard, Kalender en Mensen leesden/schreven dit zelf met een eigen
 *  useState-initialisatie, dus wisselden ze niet synchroon. Deze hook is de
 *  enige plek waar de state leeft; de viewsabelen lezen bij mount wat hier
 *  staat en updaten via localStorage + een custom event voor de andere views. */
export function readCarFilter(): string {
  return localStorage.getItem(CAR_FILTER_KEY) ?? ALL_CARS
}

export function writeCarFilter(v: string): void {
  localStorage.setItem(CAR_FILTER_KEY, v)
  window.dispatchEvent(new Event('bt-carfilter'))
}

/** Leest de filter bij mount en reageert op wijzigingen in andere views. */
export function useCarFilter(): [string, (v: string) => void] {
  const [selected, setSelected] = useState<string>(readCarFilter)
  useEffect(() => {
    const sync = () => setSelected(readCarFilter())
    window.addEventListener('bt-carfilter', sync)
    return () => window.removeEventListener('bt-carfilter', sync)
  }, [])
  return [selected, writeCarFilter]
}
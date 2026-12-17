import { useEffect, useState } from 'react'

const CAR_FILTER_KEY = '***'
export const ALL_CARS = 'all'

/** Gedeelde auto-filter-state (localStorage 'bt.carFilter') tussen views:
 *  Dashboard, Kalender en Mensen leesden/schreven dit zelf met een eigen
 *  useState-initialisatie, dus wisselden ze niet synchroon. Deze hook is de
 *  enige plek waar de state leeft; de viewsabelen lezen bij mount wat hier
 *  staat en updaten via localStorage + een custom event voor de andere views. */
export function readCarFilter(): string {
  const v = localStorage.getItem(CAR_FILTER_KEY)
  // Alleen 'all' of een positief integer-id is geldig; otherwise (null, 'null',
  // oud vuil uit eerdere sessies) terugvallen op 'all' — anders gaat er een
  // ongeldige car_id als query-param de API in (400 'must be a positive integer').
  if (!v || v === ALL_CARS) return ALL_CARS
  return /^\d+$/.test(v) && Number(v) > 0 ? v : ALL_CARS
}

export function writeCarFilter(v: string): void {
  // Alleen geldige waarden wegschrijven; anders opruien naar 'all'.
  const clean = v === ALL_CARS || (/^\d+$/.test(v) && Number(v) > 0) ? v : ALL_CARS
  localStorage.setItem(CAR_FILTER_KEY, clean)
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
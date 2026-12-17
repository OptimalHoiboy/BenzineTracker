import { useEffect } from 'react'

/**
 * Centrale "data is gewijzigd"-broadcast (Kai, dec 2026: site moet direct
 * ververen na een actie zonder handmatige refresh).
 *
 * - `notifyDataChange()` roept elke view die `useDataRefresh` gebruikt aan om
 *   haar data opnieuw te laden.
 * - `useDataRefresh(load)` is een drop-in hook: elke render mount laadt de view
 *   zelf al haar data (bestaand gedrag), en elk broadcast-event triggert een
 *   herlaadbeurt.
 */
export const DATA_CHANGE_EVENT = 'bt:datachange'

export function notifyDataChange(): void {
  window.dispatchEvent(new Event(DATA_CHANGE_EVENT))
}

export function useDataRefresh(load: () => void): void {
  useEffect(() => {
    const handler = () => load()
    window.addEventListener(DATA_CHANGE_EVENT, handler)
    return () => window.removeEventListener(DATA_CHANGE_EVENT, handler)
  }, [load])
}
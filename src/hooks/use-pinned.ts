import { useCallback, useState } from 'react'

const KEY = '***'
export const MAX_PINNED = 5

/**
 * Per-browser pin list of person ids shown on the dashboard (max MAX_PINNED).
 * Stored in localStorage — pins are a personal UI preference, not server state.
 */
export function usePinnedPersons(): {
  pinned: number[]
  isPinned: (id: number) => boolean
  toggle: (id: number) => void
} {
  const [pinned, setPinned] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(KEY)
      const arr: unknown = raw ? JSON.parse(raw) : []
      return Array.isArray(arr)
        ? arr.filter((n): n is number => typeof n === 'number').slice(0, MAX_PINNED)
        : []
    } catch {
      return []
    }
  })

  const persist = useCallback((next: number[]) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* storage full/blocked — pins just won't survive reload */
    }
  }, [])

  const toggle = useCallback(
    (id: number) => {
      setPinned((cur) => {
        const next = cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_PINNED ? cur : [...cur, id]
        persist(next)
        return next
      })
    },
    [persist],
  )

  const isPinned = useCallback((id: number) => pinned.includes(id), [pinned])

  return { pinned, isPinned, toggle }
}
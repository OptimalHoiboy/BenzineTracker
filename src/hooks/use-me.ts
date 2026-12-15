import { useCallback, useEffect, useState } from 'react'
import { api } from '@/api/client'
import { ApiError } from '@/api/errors'
import type { MeResponse } from '@/api/types'

/** Current user + saldo; null = not logged in, undefined = still loading. */
export function useMe() {
  const [me, setMe] = useState<MeResponse | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    api.get<MeResponse>('/api/me')
      .then(setMe)
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) setMe(null)
        else setError(e instanceof Error ? e.message : String(e))
      })
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { me, error, reload }
}

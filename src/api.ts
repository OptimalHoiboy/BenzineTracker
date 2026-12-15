export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface Person {
  id: number
  name: string
  is_admin: boolean
}

export interface Car {
  id: number
  name: string
  avg_l_100km: number
}

export interface Trip {
  id: number
  person_id: number
  person_name: string
  car_id: number
  car_name: string
  avg_l_100km: number
  date: string
  km: number
  l_100km_override: number | null
}

export interface Filling {
  id: number
  person_id: number
  person_name: string
  car_id: number
  car_name: string
  date: string
  liters: number
}

export interface Reservation {
  id: number
  car_id: number
  person_id: number
  person_name: string
  car_name: string
  date_start: string
  date_end: string
  note: string | null
}

export interface MeResponse {
  person: Person
  saldo_liters: number
  cars: Car[]
  recent_trips: Trip[]
}

export interface AuditEntry {
  id: number
  at: string
  actor: string | null
  action: string
  detail: string | null
}

async function request<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Geen verbinding met de server. Is de backend draaiend op poort 3000?')
  }
  if (res.status === 401) {
    // Let the app show its Login view (dev picker or OIDC redirect).
    throw new ApiError(401, 'Niet ingelogd')
  }
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Fout ${res.status}`
    throw new ApiError(res.status, msg)
  }
  return data as T
}

export const api = {
  get: <T>(p: string) => request<T>(p),
  post: <T>(p: string, body?: unknown) => request<T>(p, { method: 'POST', body }),
  patch: <T>(p: string, body?: unknown) => request<T>(p, { method: 'PATCH', body }),
  del: <T>(p: string) => request<T>(p, { method: 'DELETE' }),
}

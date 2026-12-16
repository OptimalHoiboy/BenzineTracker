// Domain types shared across server modules.

export interface PersonRow {
  id: number
  name: string
  is_admin: number
  email: string | null
  username: string | null
}

export interface CarRow {
  id: number
  name: string
  avg_l_100km: number
}

export interface TripRow {
  id: number
  person_id: number
  car_id: number
  date: string
  km: number
  l_100km_override: number | null
  created_at: string
  person_name?: string
  car_name?: string
  avg_l_100km?: number
}

export interface FillingRow {
  id: number
  person_id: number
  car_id: number
  date: string
  liters: number
  created_at: string
  person_name?: string
  car_name?: string
}

export interface ReservationRow {
  id: number
  car_id: number
  person_id: number
  date_start: string         // 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM'
  date_end: string
  start_time?: string | null // 'HH:MM' or null (for same-day bookings)
  end_time?: string | null
  note: string | null
  created_at: string
  person_name?: string
  car_name?: string
}

/** Full reservation row as returned by listReservations (joined names included). */
export interface ReservationView extends ReservationRow {
  person_name: string
  car_name: string
}

export interface AuditRow {
  id: number
  at: string
  actor: string | null
  action: string
  detail: string | null
}

export interface TokenRow {
  id: number
  person_id: number
  token: string
  created_at: string
}

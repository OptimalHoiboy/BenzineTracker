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
  car_name: string
  person_id: number
  person_name: string
  date_start: string   // 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM'
  date_end: string
  start_time?: string | null  // 'HH:MM' or null
  end_time?: string | null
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

export interface QrTrip {
  id: number
  car_name: string
  date: string
  km: number
}

export interface QrData {
  person_name: string
  saldo_liters: number
  cars: Car[]
  trips_recent: QrTrip[]
}

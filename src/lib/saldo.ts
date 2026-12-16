import type { Filling, Trip } from '@/api/types'

/** Liters consumed by one trip: override when set, else car average. */
export function tripLiters(trip: Trip): number {
  return (trip.km / 100) * (trip.l_100km_override ?? trip.avg_l_100km)
}

/** saldo = filled liters - consumed liters, for one person (all cars). */
export function personSaldo(trips: Trip[], fillings: Filling[], personId: number): number {
  const filled = fillings.filter((f) => f.person_id === personId).reduce((s, f) => s + f.liters, 0)
  const used = trips.filter((t) => t.person_id === personId).reduce((s, t) => s + tripLiters(t), 0)
  return Math.round((filled - used) * 1e6) / 1e6
}

/** saldo for one person in one specific car. */
export function personCarSaldo(trips: Trip[], fillings: Filling[], personId: number, carId: number): number {
  const filled = fillings.filter((f) => f.person_id === personId && f.car_id === carId).reduce((s, f) => s + f.liters, 0)
  const used = trips.filter((t) => t.person_id === personId && t.car_id === carId).reduce((s, t) => s + tripLiters(t), 0)
  return Math.round((filled - used) * 1e6) / 1e6
}

/**
 * Saldo per person per car, as a map carId -> liters.
 * Uses the cars list to know which car ids exist (even with no data yet).
 */
export function personCarSaldos(trips: Trip[], fillings: Filling[], personId: number, carIds: number[]): Map<number, number> {
  const out = new Map<number, number>()
  for (const cid of carIds) {
    out.set(cid, personCarSaldo(trips, fillings, personId, cid))
  }
  return out
}

/**
 * Average saldo across all cars for a person (what "All" shows).
 * = (sum of filled - sum of consumed) across all cars — same as personSaldo,
 * but we keep this separate for clarity when car filter is active.
 */
export function averageCarSaldo(trips: Trip[], fillings: Filling[], personId: number, carIds: number[]): number {
  if (carIds.length === 0) return 0
  // "All" = gemiddelde van de saldi per auto, niet het totaal.
  const perCar = carIds.map((cid) => personCarSaldo(trips, fillings, personId, cid))
  const sum = perCar.reduce((s, v) => s + v, 0)
  return Math.round((sum / carIds.length) * 1e6) / 1e6
}
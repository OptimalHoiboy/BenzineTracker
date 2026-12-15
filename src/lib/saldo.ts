import type { Filling, Trip } from '@/api/types'

/** Liters consumed by one trip: override when set, else car average. */
export function tripLiters(trip: Trip): number {
  return (trip.km / 100) * (trip.l_100km_override ?? trip.avg_l_100km)
}

/** saldo = filled liters - consumed liters, for one person. */
export function personSaldo(trips: Trip[], fillings: Filling[], personId: number): number {
  const filled = fillings.filter((f) => f.person_id === personId).reduce((s, f) => s + f.liters, 0)
  const used = trips.filter((t) => t.person_id === personId).reduce((s, t) => s + tripLiters(t), 0)
  return Math.round((filled - used) * 1e6) / 1e6
}

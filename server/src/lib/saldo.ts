import type { Db } from '../db/client.ts'

/**
 * saldo_liters = SUM(fillings.liters) - SUM(trips.km/100 * effective_consumption)
 * effective_consumption = trip override when set, else car avg_l_100km.
 */
export function saldoForPerson(db: Db, personId: number): number {
  const filled = db.prepare('SELECT COALESCE(SUM(liters), 0) AS s FROM fillings WHERE person_id = ?').get(personId) as { s: number }
  const used = db.prepare(`
    SELECT COALESCE(SUM(t.km / 100.0 * COALESCE(t.l_100km_override, c.avg_l_100km)), 0) AS s
    FROM trips t JOIN cars c ON c.id = t.car_id
    WHERE t.person_id = ?
  `).get(personId) as { s: number }
  return round6(filled.s - used.s)
}

export function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6
}

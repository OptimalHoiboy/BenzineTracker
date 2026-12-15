import { describe, expect, it } from 'vitest'
import { personSaldo, tripLiters } from '@/lib/saldo'
import type { Filling, Trip } from '@/api/types'

const trip = (over: Partial<Trip> = {}): Trip => ({
  id: 1, person_id: 1, person_name: 'Kai', car_id: 1, car_name: 'VW Polo 2013', avg_l_100km: 5.5,
  date: '2026-12-15', km: 100, l_100km_override: null, ...over,
})

const filling = (over: Partial<Filling> = {}): Filling => ({
  id: 1, person_id: 1, person_name: 'Kai', car_id: 1, car_name: 'VW Polo 2013',
  date: '2026-12-15', liters: 10, ...over,
})

describe('saldo', () => {
  it('100 km at 5.5 l/100km consumes 5.5 L', () => {
    expect(tripLiters(trip())).toBeCloseTo(5.5)
  })

  it('per-trip override replaces the car average', () => {
    expect(tripLiters(trip({ l_100km_override: 8 }))).toBeCloseTo(8)
  })

  it('filled minus consumed = saldo (10 L - 5.5 L = 4.5)', () => {
    expect(personSaldo([trip()], [filling()], 1)).toBeCloseTo(4.5)
  })

  it('other persons do not affect the saldo', () => {
    expect(personSaldo([trip()], [filling({ person_id: 2 })], 1)).toBeCloseTo(-5.5)
  })
})

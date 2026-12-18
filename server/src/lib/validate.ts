// Small request-validation helpers. Thrown errors carry .status for the error handler.

export function httpError(status: number, message: string): Error & { status: number } {
  const e = new Error(message) as Error & { status: number }
  e.status = status
  return e
}

export function badRequest(msg: string): Error & { status: number } {
  return httpError(400, msg)
}

export function notFound(msg = 'not found'): Error & { status: number } {
  return httpError(404, msg)
}

export function forbidden(msg = 'forbidden'): Error & { status: number } {
  return httpError(403, msg)
}

/** Accepts ISO date (YYYY-MM-DD) or full ISO datetime; returns the string. */
export function isoDate(v: unknown, field = 'date'): string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(v) || Number.isNaN(Date.parse(v))) {
    throw badRequest(`${field} must be an ISO date (YYYY-MM-DD or full ISO datetime)`)
  }
  return v
}

/** Positive finite number. */
export function posNumber(v: unknown, field: string): number {
  const n = Number(v)
  if (!Number.isFinite(n) || n <= 0) throw badRequest(`${field} must be a positive number`)
  return n
}

/** Optional positive finite number (null when absent/empty). */
export function optPosNumber(v: unknown, field: string): number | null {
  if (v === undefined || v === null || v === '') return null
  return posNumber(v, field)
}

export function posInt(v: unknown, field: string): number {
  const n = Number(v)
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${field} must be a positive integer`)
  return n
}

export function requiredString(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v.trim()) throw badRequest(`${field} is required`)
  return v.trim()
}
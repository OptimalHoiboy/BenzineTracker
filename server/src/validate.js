// Small request-validation helpers. Thrown errors carry .status for the error handler.

export function badRequest(msg) {
  const e = new Error(msg);
  e.status = 400;
  return e;
}

export function notFound(msg = 'not found') {
  const e = new Error(msg);
  e.status = 404;
  return e;
}

/** Accepts ISO date (YYYY-MM-DD) or full ISO datetime; returns the string. */
export function isoDate(v, field = 'date') {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(v) || Number.isNaN(Date.parse(v))) {
    throw badRequest(`${field} must be an ISO date (YYYY-MM-DD or full ISO datetime)`);
  }
  return v;
}

/** Positive finite number. */
export function posNumber(v, field) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw badRequest(`${field} must be a positive number`);
  return n;
}

/** Optional positive finite number (null when absent/empty). */
export function optPosNumber(v, field) {
  if (v === undefined || v === null || v === '') return null;
  return posNumber(v, field);
}

export function posInt(v, field) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${field} must be a positive integer`);
  return n;
}

export function requiredString(v, field) {
  if (typeof v !== 'string' || !v.trim()) throw badRequest(`${field} is required`);
  return v.trim();
}
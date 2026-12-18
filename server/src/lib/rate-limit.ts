// Simple in-memory fixed-window rate limiter (no external dependency).
// Keyed by IP (trust proxy is on, so req.ip is the real client behind NPM).

interface Window {
  count: number
  resetAt: number
}

const windows = new Map<string, Window>()

// Sweep old entries occasionally so the map doesn't grow unbounded.
let lastSweep = Date.now()
function sweep(now: number): void {
  if (now - lastSweep < 60_000) return
  lastSweep = now
  for (const [key, w] of windows) {
    if (w.resetAt <= now) windows.delete(key)
  }
}

export interface RateLimitOptions {
  /** Max requests per window per key. */
  limit: number
  /** Window length in milliseconds. */
  windowMs: number
}

/**
 * Returns middleware that rate-limits by req.ip within a fixed window.
 * On exceed: 429 JSON with Retry-After header.
 */
export function rateLimit(opts: RateLimitOptions) {
  const { limit, windowMs } = opts
  return (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction): void => {
    const now = Date.now()
    sweep(now)
    const key = `${req.ip ?? 'unknown'}:${req.baseUrl}${req.path}`
    let w = windows.get(key)
    if (!w || w.resetAt <= now) {
      w = { count: 0, resetAt: now + windowMs }
      windows.set(key, w)
    }
    w.count++
    if (w.count > limit) {
      const retryAfter = Math.ceil((w.resetAt - now) / 1000)
      res.setHeader('Retry-After', String(retryAfter))
      res.status(429).json({ error: 'too many requests' })
      return
    }
    next()
  }
}
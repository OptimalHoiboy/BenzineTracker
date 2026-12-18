// Simple in-memory fixed-window rate limiter (no external dependency).
// Each rateLimit() call gets its OWN window map, so different limiters
// (e.g. QR read vs QR write) don't share counters.

interface Window {
  count: number
  resetAt: number
}

export interface RateLimitOptions {
  /** Max requests per window per IP. */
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
  const windows = new Map<string, Window>()
  let lastSweep = Date.now()

  return (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction): void => {
    const now = Date.now()
    // Sweep stale entries at most once per minute.
    if (now - lastSweep >= 60_000) {
      lastSweep = now
      for (const [key, w] of windows) {
        if (w.resetAt <= now) windows.delete(key)
      }
    }
    const key = req.ip ?? 'unknown'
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
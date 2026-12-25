/*
 * In-memory sliding-window limiter. State lives in one server instance and resets on cold
 * start, so treat it as a speed bump, not a guarantee. For a hard limit, add a Vercel
 * Firewall rate-limit rule as well.
 */
export function createLimiter({ windowMs, max, maxKeys = 5000 }: { windowMs: number; max: number; maxKeys?: number }) {
  const hits = new Map<string, { at: number; n: number }[]>()

  function used(key: string, now = Date.now()) {
    const recent = (hits.get(key) ?? []).filter((h) => now - h.at < windowMs)
    hits.set(key, recent)
    return recent.reduce((s, h) => s + h.n, 0)
  }

  return {
    /** True when `cost` more units would go over the limit. */
    blocked(key: string, cost = 1) {
      return used(key) + cost > max
    },
    /** Record `cost` units against the key. */
    add(key: string, cost = 1) {
      if (hits.size > maxKeys) hits.clear()
      used(key)
      hits.get(key)!.push({ at: Date.now(), n: cost })
    },
    reset(key: string) {
      hits.delete(key)
    },
  }
}

export const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local"

/** Same-site check for browser POSTs. Browsers always send Origin on fetch POSTs, so a missing one is refused too. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin")
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host")
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

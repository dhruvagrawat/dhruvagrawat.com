import { afterEach, describe, expect, it, vi } from "vitest"
import { createLimiter, sameOrigin } from "@/lib/rate-limit"

afterEach(() => vi.useRealTimers())

describe("createLimiter", () => {
  it("blocks after max units and frees them after the window", () => {
    vi.useFakeTimers()
    const l = createLimiter({ windowMs: 1000, max: 3 })
    l.add("ip", 2)
    expect(l.blocked("ip")).toBe(false)
    expect(l.blocked("ip", 2)).toBe(true)
    l.add("ip")
    expect(l.blocked("ip")).toBe(true)
    expect(l.blocked("other")).toBe(false)
    vi.advanceTimersByTime(1001)
    expect(l.blocked("ip", 3)).toBe(false)
  })

  it("reset clears a key", () => {
    const l = createLimiter({ windowMs: 60_000, max: 1 })
    l.add("k")
    l.reset("k")
    expect(l.blocked("k")).toBe(false)
  })
})

describe("sameOrigin", () => {
  const req = (h: Record<string, string>) => new Request("https://dhruvagrawat.com/api/x", { method: "POST", headers: h })
  it("accepts same host", () => expect(sameOrigin(req({ origin: "https://dhruvagrawat.com", host: "dhruvagrawat.com" }))).toBe(true))
  it("rejects other hosts", () => expect(sameOrigin(req({ origin: "https://evil.example", host: "dhruvagrawat.com" }))).toBe(false))
  it("rejects a missing origin", () => expect(sameOrigin(req({ host: "dhruvagrawat.com" }))).toBe(false))
  it("rejects a malformed origin", () => expect(sameOrigin(req({ origin: "null", host: "dhruvagrawat.com" }))).toBe(false))
})

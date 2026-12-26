import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { SESSION_MS, checkPassword, sessionToken, verifySession } from "@/lib/admin-auth"

const env = { ...process.env }
beforeEach(() => {
  process.env.ADMIN_PASSWORD = "correct horse"
  delete process.env.NEXT_PUBLIC_ADMIN_PASSWORD
})
afterEach(() => {
  process.env = { ...env }
})

describe("admin auth", () => {
  it("checks the password", () => {
    expect(checkPassword("correct horse")).toBe(true)
    expect(checkPassword("correct hors")).toBe(false)
    expect(checkPassword("")).toBe(false)
  })

  it("never falls back to the public env var", () => {
    delete process.env.ADMIN_PASSWORD
    process.env.NEXT_PUBLIC_ADMIN_PASSWORD = "leaked"
    expect(checkPassword("leaked")).toBe(false)
    expect(sessionToken()).toBe("")
  })

  it("issues tokens that verify until they expire", () => {
    const now = 1_700_000_000_000
    const t = sessionToken(now)
    expect(t).toMatch(/^\d+\.[0-9a-f]{64}$/)
    expect(verifySession(t, now + 1000)).toBe(true)
    expect(verifySession(t, now + SESSION_MS + 1)).toBe(false)
  })

  it("rejects tampered or foreign tokens", () => {
    const t = sessionToken()
    const [exp, sig] = t.split(".")
    expect(verifySession(`${Number(exp) + 1e9}.${sig}`)).toBe(false)
    expect(verifySession(`${exp}.${"0".repeat(64)}`)).toBe(false)
    expect(verifySession("garbage")).toBe(false)
    expect(verifySession("")).toBe(false)
  })

  it("signs everyone out when the password changes", () => {
    const t = sessionToken()
    process.env.ADMIN_PASSWORD = "new password"
    expect(verifySession(t)).toBe(false)
  })
})

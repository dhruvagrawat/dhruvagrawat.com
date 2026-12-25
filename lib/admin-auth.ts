import { createHmac, timingSafeEqual } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"

/*
 * Server-side admin check for the write APIs.
 * The password (ADMIN_PASSWORD, server-only) is compared on the server; the browser only holds an
 * httpOnly cookie of the form `<expiry>.<signature>`, signed with a key derived from the password.
 * Sessions expire after SESSION_MS, and changing the password signs everyone out.
 */
export const ADMIN_COOKIE = "admin_session"
export const SESSION_MS = 12 * 60 * 60 * 1000

const password = () => process.env.ADMIN_PASSWORD || ""

function sign(expiry: string, pw: string) {
  return createHmac("sha256", `dhruvagrawat.com:admin:${pw}`).update(expiry).digest("hex")
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function checkPassword(input: string) {
  const pw = password()
  return Boolean(pw) && safeEqual(input, pw)
}

export function sessionToken(now = Date.now()) {
  const pw = password()
  if (!pw) return ""
  const expiry = String(now + SESSION_MS)
  return `${expiry}.${sign(expiry, pw)}`
}

export function verifySession(token: string, now = Date.now()) {
  const pw = password()
  const [expiry, sig] = token.split(".")
  if (!pw || !expiry || !sig || !/^\d+$/.test(expiry) || Number(expiry) < now) return false
  return safeEqual(sig, sign(expiry, pw))
}

export const isAdmin = (req: NextRequest) => verifySession(req.cookies.get(ADMIN_COOKIE)?.value ?? "")

/** Returns a 401 response when the caller isn't the logged-in admin, otherwise null. */
export function requireAdmin(req: NextRequest) {
  return isAdmin(req) ? null : NextResponse.json({ error: "Unauthorized" }, { status: 401 })
}

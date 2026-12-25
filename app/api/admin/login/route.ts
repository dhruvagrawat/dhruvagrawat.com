import { NextRequest, NextResponse } from "next/server"
import { ADMIN_COOKIE, SESSION_MS, checkPassword, sessionToken } from "@/lib/admin-auth"
import { clientIp, createLimiter, sameOrigin } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

// 10 wrong passwords per IP per 15 minutes; a correct login clears the count
const failures = createLimiter({ windowMs: 15 * 60 * 1000, max: 10 })

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Requests must come from this site." }, { status: 403 })
  const ip = clientIp(req)
  if (failures.blocked(ip)) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 })
  }
  const { password } = await req.json().catch(() => ({ password: "" }))
  await new Promise((r) => setTimeout(r, 400))
  if (!checkPassword(String(password ?? ""))) {
    failures.add(ip)
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 })
  }
  failures.reset(ip)
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ADMIN_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_MS / 1000,
  })
  return res
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(ADMIN_COOKIE)
  return res
}

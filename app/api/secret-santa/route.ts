import { NextResponse } from "next/server"
import { clientIp, createLimiter, sameOrigin } from "@/lib/rate-limit"
import { drawDerangement, parseInput, sendSantaEmails, SendError } from "@/lib/secret-santa"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Speed bumps against using the draw to mail strangers: per-IP draws and emails, plus a ceiling
// on emails per server instance per day. Pair with a Vercel Firewall rule for a hard limit.
const HOUR = 60 * 60 * 1000
const drawsPerIp = createLimiter({ windowMs: HOUR, max: 6 })
const emailsPerIp = createLimiter({ windowMs: 24 * HOUR, max: 300 })
const emailsPerDay = createLimiter({ windowMs: 24 * HOUR, max: 2000, maxKeys: 1 })

export async function POST(req: Request) {
  if (!sameOrigin(req)) {
    return NextResponse.json({ error: "Requests must come from this site." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 })
  }

  // honeypot: real people never fill this hidden field
  if (typeof body.website === "string" && body.website.trim()) {
    return NextResponse.json({ ok: true, sent: 0 })
  }

  const parsed = parseInput(body)
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const { input } = parsed

  const ip = clientIp(req)
  const people = input.participants.length
  if (drawsPerIp.blocked(ip) || emailsPerIp.blocked(ip, people)) {
    return NextResponse.json({ error: "That's a lot of draws! Please wait a while before trying again." }, { status: 429 })
  }
  if (emailsPerDay.blocked("all", people)) {
    return NextResponse.json({ error: "Today's email allowance is used up. Please try again tomorrow." }, { status: 429 })
  }
  drawsPerIp.add(ip)
  emailsPerIp.add(ip, people)
  emailsPerDay.add("all", people)

  try {
    const target = drawDerangement(input.participants.length)
    const sent = await sendSantaEmails(input, target)
    // only counts go back: the pairings never leave the server
    return NextResponse.json({ ok: true, sent, group: input.group })
  } catch (e) {
    if (e instanceof SendError) return NextResponse.json({ error: e.message }, { status: e.status })
    console.error("[secret-santa]", e)
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  }
}

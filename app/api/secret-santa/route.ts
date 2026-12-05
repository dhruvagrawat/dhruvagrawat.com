import { NextResponse } from "next/server"
import { drawDerangement, parseInput, sendSantaEmails, SendError } from "@/lib/secret-santa"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/* Light abuse guard: a few draws per address per hour (per server instance). */
const hits = new Map<string, number[]>()
const WINDOW = 60 * 60 * 1000
const MAX_DRAWS = 6

function limited(ip: string) {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW)
  if (recent.length >= MAX_DRAWS) return true
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return false
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin")
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host")
  if (origin && host && new URL(origin).host !== host) {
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

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local"
  if (limited(ip)) {
    return NextResponse.json({ error: "That's a lot of draws! Please wait a while before trying again." }, { status: 429 })
  }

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

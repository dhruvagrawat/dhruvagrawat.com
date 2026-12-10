import { NextResponse } from "next/server"
import { STALE_AFTER_MS, getStatusClient, hasSupabaseEnv, liveSnapshot, runChecks } from "@/lib/status"
import { fallbackServices } from "@/content/status-services"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const HISTORY = 90

// GET /api/status/services
// Returns the services listed in content/status-services.ts,
// each with its latest check, the last 90 checks oldest → newest, and uptime %.
// If the newest check is older than 5 minutes, a fresh round of checks runs first, so the
// page stays live even without a frequent cron job.
// Without Supabase (or if it's down), it falls back to checking content/status-services.ts
// live, so the page always shows something real. `mode` tells the page which one it got.
async function liveResponse(notice: string) {
  console.warn(`[status] live mode: ${notice}`)
  return NextResponse.json(
    {
      services: await liveSnapshot(),
      privateCount: 0,
      privateUnlocked: false,
      privateConfigured: false,
      canCheck: false,
      checkedNow: true,
      mode: "live",
      notice,
    },
    { headers: { "cache-control": "no-store" } }
  )
}

const norm = (u: string) => u.replace(/\/+$/, "").toLowerCase()

let lastSync = 0
/** Make the status_services table match content/status-services.ts: update or add each listed
    service, and switch off (active = false) every row that isn't listed, client services included.
    Nothing is deleted, so check history is kept. Runs at most every 10 minutes per instance. */
async function syncServices(client: ReturnType<typeof getStatusClient>["client"]) {
  if (Date.now() - lastSync < 10 * 60 * 1000) return
  lastSync = Date.now()
  const { data: rows, error } = await client.from("status_services").select("id, url, name, group_name, description, is_private, active")
  if (error || !rows) return
  const listed = new Set(fallbackServices.map((s) => norm(s.url)))
  await Promise.all([
    ...fallbackServices.map((svc) => {
      const row = rows.find((r) => norm(r.url) === norm(svc.url))
      const fields = { name: svc.name, url: svc.url, group_name: svc.group, description: svc.description ?? null, type: svc.type ?? "website", is_private: false, active: true }
      return row ? client.from("status_services").update(fields).eq("id", row.id) : client.from("status_services").insert(fields)
    }),
    ...rows.filter((r) => r.active && !listed.has(norm(r.url))).map((r) => client.from("status_services").update({ active: false }).eq("id", r.id)),
  ])
}

export async function GET() {
  if (!hasSupabaseEnv()) return liveResponse("Supabase isn't configured")

  const { client, canWrite } = getStatusClient()
  if (canWrite) await syncServices(client).catch((e) => console.warn("[status] sync failed", e))

  const { data: rows, error } = await client
    .from("status_services")
    .select("id, name, url, group_name, description, is_private, type")
    .eq("active", true)
    .abortSignal(AbortSignal.timeout(8_000))

  if (error) return liveResponse(`Database unavailable: ${error.message}`)
  // only what's listed in content/status-services.ts, in that order
  const services = fallbackServices
    .map((svc) => rows?.find((r) => norm(r.url) === norm(svc.url)))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
  if (!services.length) return liveResponse("No services in the database yet")

  // Re-check every service whose newest check is missing or older than 5 minutes
  // (only possible with the service-role key).
  let checkedNow = false
  if (canWrite) {
    const { data: recent } = await client
      .from("status_checks")
      .select("service_id")
      .in("service_id", services.map((s) => s.id))
      .gte("checked_at", new Date(Date.now() - STALE_AFTER_MS).toISOString())
    const fresh = new Set((recent ?? []).map((r) => r.service_id))
    const stale = services.filter((s) => !fresh.has(s.id))
    if (stale.length) {
      await runChecks(client, stale)
      checkedNow = true
    }
  }

  const enriched = await Promise.all(
    services.map(async (svc) => {
      const { data: checks } = await client
        .from("status_checks")
        .select("status, response_time_ms, status_code, error_message, checked_at")
        .eq("service_id", svc.id)
        .order("checked_at", { ascending: false })
        .limit(HISTORY)

      const newestFirst = checks ?? []
      const upCount = newestFirst.filter((c) => c.status === "up").length
      const uptimePct = newestFirst.length ? Math.round((upCount / newestFirst.length) * 1000) / 10 : null

      return {
        ...svc,
        is_private: false,
        latest: newestFirst[0] ?? null,
        history: [...newestFirst].reverse(), // oldest → newest, left → right
        uptimePct,
      }
    })
  )

  return NextResponse.json(
    {
      services: enriched,
      privateCount: 0,
      privateUnlocked: false,
      privateConfigured: false,
      canCheck: canWrite,
      checkedNow,
      mode: "database",
    },
    { headers: { "cache-control": "no-store" } }
  )
}

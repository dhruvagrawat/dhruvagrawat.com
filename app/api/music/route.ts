import { requireAdmin } from "@/lib/admin-auth"
import { issues, trackSchema } from "@/lib/music/schema"
import { serviceClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const { data, error } = await serviceClient().from("music").select("*").order("created_at", { ascending: false })
    if (error) throw error
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied

  try {
    const parsed = trackSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: issues(parsed.error) }, { status: 400 })
    const body = parsed.data
    const { data, error } = await serviceClient().from("music").insert([body]).select()
    if (error) throw error
    return NextResponse.json(data[0], { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}

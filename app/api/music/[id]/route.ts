import { requireAdmin } from "@/lib/admin-auth"
import { issues, trackUpdateSchema } from "@/lib/music/schema"
import { serviceClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req)
  if (denied) return denied

  try {
    const parsed = trackUpdateSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: issues(parsed.error) }, { status: 400 })
    const body = parsed.data
    const { data, error } = await serviceClient()
      .from("music")
      .update(body)
      .eq("id", (await params).id)
      .select()
    if (error) throw error
    return NextResponse.json(data[0])
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req)
  if (denied) return denied

  try {
    const { error } = await serviceClient().from("music").delete().eq("id", (await params).id)
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}

import { describe, expect, it } from "vitest"
import { trackSchema, trackUpdateSchema } from "@/lib/music/schema"

describe("trackSchema", () => {
  it("accepts a normal track, normalises the slug and drops unknown keys", () => {
    const r = trackSchema.parse({ title: "Night Drive", slug: "Night_Drive -- v2", audio_url: "/music/a.mp3", image_url: "https://x.example/a.jpg", tags: ["edm"], duration: 200, id: "x", created_at: "y" })
    expect(r).toEqual({ title: "Night Drive", slug: "night-drive-v2", audio_url: "/music/a.mp3", image_url: "https://x.example/a.jpg", tags: ["edm"], duration: 200 })
  })

  it.each([
    { title: "", slug: "a" },
    { title: "A", slug: "!!!" },
    { title: "A", slug: "a", image_url: "javascript:alert(1)" },
    { title: "A", slug: "a", audio_url: "data:text/html,x" },
    { title: "A", slug: "a", duration: -1 },
    { title: "A", slug: "a", tags: Array(21).fill("t") },
  ])("rejects %j", (body) => expect(trackSchema.safeParse(body).success).toBe(false))

  it("allows partial updates", () => expect(trackUpdateSchema.parse({ artist: "Me" })).toEqual({ artist: "Me" }))
})

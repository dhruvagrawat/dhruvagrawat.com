// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { KIT, KIT_CATS, getKit, kitHref } from "@/lib/kit/catalog"
import { MODULES } from "@/lib/kit/load"


describe("tool catalog", () => {
  it("has unique slugs", () => {
    const slugs = KIT.map((t) => t.slug)
    expect(slugs.length - new Set(slugs).size).toBe(0)
  })

  it("uses URL-safe slugs and filled-in names and descriptions", () => {
    for (const t of KIT) {
      expect(t.slug, t.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      expect(t.name.length, t.slug).toBeGreaterThan(1)
      expect(t.desc.length, t.slug).toBeGreaterThan(10)
      expect(KIT_CATS, t.slug).toContain(t.cat)
    }
  })

  it("gives every category some tools", () => {
    for (const c of KIT_CATS) expect(KIT.some((t) => t.cat === c || t.also.includes(c)), c).toBe(true)
  })

  it("has an implementation for every tool page", async () => {
    const specs = Object.fromEntries(await Promise.all(Object.entries(MODULES).map(async ([k, load]) => [k, (await load()).default])))
    const missing = KIT.filter((t) => !t.href && !specs[t.mod]?.[t.slug]).map((t) => `${t.mod}/${t.slug}`)
    expect(missing).toEqual([])
  }, 60_000)

  it("links standalone tools to site paths", () => {
    for (const t of KIT.filter((x) => x.href)) expect(t.href, t.slug).toMatch(/^\//)
    expect(getKit("pdf-merge") && kitHref(getKit("pdf-merge")!)).toBe("/tools/pdf-merge")
  })
})

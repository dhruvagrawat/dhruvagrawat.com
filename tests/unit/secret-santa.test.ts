import { describe, expect, it } from "vitest"
import { LIMITS, drawDerangement, parseInput, santaEmail } from "@/lib/secret-santa"

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, email: `p${i}@example.com` }))

describe("parseInput", () => {
  it("accepts a valid group and trims fields", () => {
    const r = parseInput({ group: "  Office  ", participants: people(3), budget: " $20 " })
    expect("input" in r && r.input).toMatchObject({ group: "Office", budget: "$20" })
  })

  it("skips fully blank rows", () => {
    const r = parseInput({ group: "G", participants: [...people(3), { name: "", email: "" }] })
    expect("input" in r && r.input.participants).toHaveLength(3)
  })

  it.each([
    [{ participants: people(3) }, /group a name/],
    [{ group: "G", participants: people(2) }, /at least 3/],
    [{ group: "G", participants: [...people(2), { name: "", email: "x@example.com" }] }, /needs a name/],
    [{ group: "G", participants: [...people(2), { name: "X", email: "not-an-email" }] }, /doesn't look right/],
    [{ group: "G", participants: [...people(3), { name: "Dup", email: "P0@EXAMPLE.com" }] }, /twice/],
    [{ group: "G", participants: people(LIMITS.maxPeople + 1) }, /more than/],
  ])("rejects bad input %#", (body, msg) => {
    const r = parseInput(body)
    expect("error" in r && r.error).toMatch(msg)
  })

  it("handles garbage bodies without throwing", () => {
    for (const b of [null, undefined, 42, "x", [], { participants: "nope" }]) expect("error" in parseInput(b)).toBe(true)
  })
})

describe("drawDerangement", () => {
  it.each([2, 3, 5, 17, 100])("is a permutation with no self-draws for n=%i", (n) => {
    for (let k = 0; k < 50; k++) {
      const t = drawDerangement(n)
      expect(new Set(t).size).toBe(n)
      t.forEach((v, i) => {
        expect(v).not.toBe(i)
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThan(n)
      })
    }
  })

  it("reaches every derangement of 3 people", () => {
    const seen = new Set<string>()
    for (let k = 0; k < 200; k++) seen.add(drawDerangement(3).join())
    expect(seen).toEqual(new Set(["1,2,0", "2,0,1"]))
  })

  it("refuses fewer than 2 people", () => expect(() => drawDerangement(1)).toThrow())
})

describe("santaEmail", () => {
  it("escapes HTML from user input", () => {
    const r = parseInput({ group: "<script>x</script>", participants: [{ name: "<b>A</b>", email: "a@example.com", wishlist: "\"><img src=x onerror=alert(1)>" }, ...people(2)] })
    if (!("input" in r)) throw new Error(r.error)
    const [a, b] = r.input.participants
    // subject and plain-text bodies are not HTML, so only the html part is escaped
    const { html } = santaEmail(r.input, b, a)
    expect(html).not.toMatch(/<script>|<img src=x|<b>A<\/b>/)
    expect(html).toMatch(/&lt;script&gt;/)
  })
})

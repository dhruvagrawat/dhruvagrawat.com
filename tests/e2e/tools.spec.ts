import { expect, test } from "@playwright/test"

test("tools search filters the list", async ({ page }) => {
  await page.goto("/tools")
  const search = page.getByRole("searchbox", { name: "Search tools" }).or(page.getByLabel("Search tools"))
  await search.fill("merge pdf")
  await expect(page.getByRole("link", { name: /Merge PDF/i }).first()).toBeVisible()
  await search.fill("zzzz-no-such-tool")
  await expect(page.getByRole("link", { name: /Merge PDF/i })).toHaveCount(0)
})

// One text-in, text-out tool from several categories, run end to end in the browser.
const RUNS: { slug: string; input: string; expect: RegExp }[] = [
  { slug: "lowercase", input: "Hello WORLD", expect: /^hello world$/ },
  { slug: "json-minifier", input: '{ "a": 1,\n  "b": [2] }', expect: /^\{"a":1,"b":\[2\]\}$/ },
  { slug: "csv-to-json", input: "name,age\nAsha,30", expect: /"age": 30/ },
  { slug: "base64-decode", input: "aGk=", expect: /^hi$/ },
]

for (const r of RUNS) {
  test(`tool ${r.slug} turns input into output`, async ({ page }) => {
    const res = await page.goto(`/tools/${r.slug}`)
    expect(res?.status()).toBe(200)
    const input = page.locator("textarea:not([readonly])").first()
    await input.fill(r.input)
    await expect(page.locator("textarea[readonly]").first()).toHaveValue(r.expect)
  })
}

test("a file tool page shows its drop zone", async ({ page }) => {
  await page.goto("/tools/pdf-merge")
  await expect(page.locator('input[type="file"]').first()).toBeAttached()
})

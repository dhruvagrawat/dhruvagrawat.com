import { expect, test } from "@playwright/test"

const PAGES = ["/", "/projects", "/about", "/photography", "/travel", "/music", "/blogs", "/resipy", "/tools", "/tools/json-minifier", "/status", "/secret-santa", "/time", "/weather"]

for (const path of PAGES) {
  test(`${path} loads without errors or sideways scroll`, async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const res = await page.goto(path, { waitUntil: "load" })
    expect(res?.status()).toBe(200)
    await expect(page.locator("h1").first()).toBeVisible()
    await page.waitForTimeout(500)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
  })
}

test("unknown pages return 404", async ({ page }) => {
  for (const path of ["/nope", "/tools/nope", "/projects/nope"]) expect((await page.goto(path))?.status(), path).toBe(404)
})

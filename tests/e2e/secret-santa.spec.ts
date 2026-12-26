import { expect, test } from "@playwright/test"

test("secret santa blocks a draw with too few people and never calls the API", async ({ page }) => {
  let posted = false
  await page.route("**/api/secret-santa", (route) => {
    posted = true
    return route.abort()
  })
  await page.goto("/secret-santa")
  await page.getByPlaceholder("e.g. The Sharma Family").fill("Test group")
  await page.getByPlaceholder("Name").first().fill("Only One")
  await page.getByPlaceholder("email@example.com").first().fill("one@example.com")
  await page.locator('button[type="submit"]').click({ force: true })
  await expect(page.getByText(/at least 3/i).first()).toBeVisible()
  expect(posted).toBe(false)
})

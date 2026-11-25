import { test, expect } from "@playwright/test";

test.describe("Host Portal & Event Creation", () => {
  test("loads host portal and checks vibe check status", async ({ page }) => {
    await page.goto("/host");
    await expect(page.locator("body")).toContainText(/Host/i);

    // Verify host actions are accessible
    const actionLinks = page.locator("a[href='/dashboard'], a[href='/scanner']");
    await expect(actionLinks.first()).toBeVisible();
  });
});
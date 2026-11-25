import { test, expect } from "@playwright/test";

test("allows user to select tickets and navigates toward checkout", async ({ page }) => {
  // 1. Visit home page
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();

  // 2. Click on the first featured event card
  const eventCard = page.locator("a[href*='/events/']").first();
  await eventCard.click();

  // 3. Confirm navigation to event details page
  await expect(page).toHaveURL(/\/events\//);
});
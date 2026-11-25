import { test, expect } from "@playwright/test";

test.describe("Ticket Checkout Flow", () => {
  test("allows selecting tickets and navigates to hold timer checkout", async ({ page }) => {
    // 1. Visit event details page
    await page.goto("/events/abuja-tech-conclave-2026");
    await expect(page.locator("h1")).toContainText(/Abuja Tech/i);

    // 2. Select VIP Ticket quantity
    const vipAddBtn = page.locator("button:has-text('+')").first();
    await vipAddBtn.click();

    // 3. Click Checkout CTA
    const checkoutBtn = page.locator("button:has-text('Proceed to Checkout'), button:has-text('Checkout')").first();
    await expect(checkoutBtn).toBeEnabled();
    await checkoutBtn.click();

    // 4. Verify redirected to checkout route with timer
    await expect(page).toHaveURL(/\/checkout/);
    await expect(page.locator("text=/\\d{2}:\\d{2}/")).toBeVisible();
  });
});
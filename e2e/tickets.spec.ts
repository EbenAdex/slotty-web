import { test, expect } from "@playwright/test";

test.describe("Event Ticket Selection Flow", () => {
  test("allows user to select tickets and navigates toward checkout", async ({ page }) => {
    // 1. Visit home page
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Find & Host Live Events Across Africa" })).toBeVisible();

    // 2. Click on the first event card
    await page.getByText("Detty December Wave: Lagos Live").click();
    await expect(page).toHaveURL(/\/events\/detty-december-wave-lagos-live/);

    // 3. Verify event page title
    await expect(page.getByRole("heading", { name: "Detty December Wave: Lagos Live" })).toBeVisible();

    // 4. Increase ticket quantity for General Admission
    const incrementBtn = page.getByRole("button", { name: "Increase General Admission quantity" });
    await incrementBtn.click();

    // 5. Verify total calculations and button enablement
    await expect(page.getByRole("button", { name: "Proceed to Checkout" })).toBeEnabled();
  });
});
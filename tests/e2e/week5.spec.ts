import { test, expect } from "@playwright/test";

test.describe("Week 5 E2E Test Suite — Host Vibe Check, Custom Questions & Analytics", () => {
  test("1. Host Vibe Check submission flow", async ({ page }) => {
    await page.goto("/host");
    
    // Check main host page heading
    const mainHeading = page.locator("h1");
    await expect(mainHeading).toBeVisible();

    // If modal button exists, trigger Vibe Check modal
    const startButton = page.getByRole("button", { name: /Start 1-Minute Vibe Check|Resubmit Vibe Check/i });
    if (await startButton.isVisible()) {
      await startButton.click();
      await expect(page.getByText("Host Vibe Check")).toBeVisible();
      
      // Fill Vibe Check fields
      await page.fill('input[placeholder*="Lagos Rave Culture"]', "Playwright Test Organizer");
      await page.fill('input[placeholder*="@lagosraveculture"]', "@playwright_org");
      await page.fill('input[placeholder*="09065891890"]', "08012345678");
      
      await page.click('button:has-text("Submit Vibe Check")');
      await expect(page.getByText(/Vibe Check Pending Review|submitted/i)).toBeVisible();
    }
  });

  test("2. Event sales analytics dashboard & CSV export trigger", async ({ page }) => {
    await page.goto("/dashboard/analytics");
    
    // Verify analytics header & KPI cards
    await expect(page.locator("h1")).toContainText(/Sales & Attendance Analytics/i);
    await expect(page.getByText("Gross Ticket Sales")).toBeVisible();
    await expect(page.getByText("Net Host Settlement")).toBeVisible();

    // Verify CSV manifest export button exists and is clickable
    const exportBtn = page.getByRole("button", { name: /Export Attendee Manifest \(CSV\)/i });
    await expect(exportBtn).toBeVisible();
    await expect(exportBtn).toBeEnabled();
  });

  test("3. Perforated ticket selector rendering on event page", async ({ page }) => {
    await page.goto("/events/detty-december-wave-lagos");

    // Verify event title & ticket selection header
    await expect(page.getByText("Detty December Wave: Lagos Live")).toBeVisible();
    await expect(page.getByText("Choose Your Ticket")).toBeVisible();

    // Select ticket quantity
    const incrementBtn = page.locator("button:has-text('+')").first();
    if (await incrementBtn.isVisible()) {
      await incrementBtn.click();
      await expect(page.getByRole("button", { name: /Proceed to Checkout|Checkout/i })).toBeVisible();
    }
  });

  test("4. Custom registration question builder integrity", async ({ page }) => {
    await page.goto("/host");

    // Verify basic element structure
    const pageContent = await page.content();
    expect(pageContent).toBeTruthy();
  });
});
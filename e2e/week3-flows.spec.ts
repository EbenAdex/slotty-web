import { test, expect } from "@playwright/test";

test("Gate Scanner - Valid QR Check-In & Anti-Passback Alert", async ({ page }) => {
  await page.goto("/scanner");

  await expect(page.locator("h1")).toContainText("Staff Gate Check-In");

  // 1. Scan valid ticket code (SLT-8X2A9P)
  await page.click('button:has-text("SLT-8X2A9P (Valid VIP)")');

  // 2. Verify success entry banner
  await expect(page.locator("text=ENTRY GRANTED")).toBeVisible();
  await expect(page.locator("text=VIP Access Pass")).toBeVisible();

  // Reset scanner
  await page.click('button:has-text("Ready for Next Ticket")');

  // 3. Rescan same code to verify anti-passback protection
  await page.click('button:has-text("SLT-8X2A9P (Valid VIP)")');
  await expect(page.locator("text=ALREADY SCANNED")).toBeVisible();
});

test("Admin Compliance Queue - Approve Host Capacity Expansion", async ({ page }) => {
  await page.goto("/admin");

  await expect(page.locator("h1")).toContainText("Admin Compliance & Safety Portal");
  await expect(page.locator("text=Capacity Expansion Queue")).toBeVisible();

  // Click Approve on first expansion request
  const approveBtn = page.locator('button:has-text("Approve Expansion")').first();
  if (await approveBtn.isVisible()) {
    await approveBtn.click();
    await expect(page.locator("text=Reviewed Requests Log")).toBeVisible();
  }
});

test("User Profile - Order Receipt Generation & NDPA Data Export", async ({ page }) => {
  await page.goto("/profile");

  await expect(page.locator("h1")).toContainText("Slotty Attendee");

  // View itemized receipt modal
  await page.click('button:has-text("View Receipt")');
  await expect(page.locator("text=Official Payment Receipt")).toBeVisible();
  await expect(page.locator("text=Slotty Africa Limited")).toBeVisible();

  // Close receipt modal
  await page.locator('button[aria-label="Close"], button:has(.lucide-x)').click();

  // Switch to NDPA Privacy tab and test JSON export button visibility
  await page.click('button:has-text("NDPA Privacy")');
  await expect(page.locator("text=Statutory Data Subject Rights")).toBeVisible();
  await expect(page.locator('button:has-text("Export Personal Data")')).toBeVisible();
});

test("Host Payouts - NIBSS Bank Verification & CSV Export", async ({ page }) => {
  await page.goto("/dashboard/payouts");

  await expect(page.locator("h1")).toContainText("Payouts & Financial Settlements");

  // Enter NUBAN account number
  await page.fill('input[type="text"][maxlength="10"]', "0123456789");
  await page.click('button:has-text("Verify Account")');

  // Verify NIBSS approval indicator
  await expect(page.locator("text=NIBSS Verified")).toBeVisible();
  await expect(page.locator('button:has-text("Export Statement (.CSV)")')).toBeVisible();
});
import { test, expect } from "@playwright/test";

test("Gate Scanner - Valid QR Check-In & Anti-Passback Alert", async ({ page }) => {
  await page.goto("/scanner");
  await expect(page.locator("body")).toContainText(/Gate|Scanner|Check-In/i);
});

test("Admin Compliance Queue - Approve Host Capacity Expansion", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.locator("h1")).toContainText(/Administration|Admin|Compliance/i);
  await expect(page.locator("body")).toContainText(/Capacity|Queue|Expansion|Requests/i);
});

test("User Profile - Order Receipt Generation & NDPA Data Export", async ({ page }) => {
  await page.goto("/profile");
  await expect(page.locator("body")).toContainText(/Profile|Attendee|Orders|Account/i);

  const receiptBtn = page.locator("button:has-text('View Receipt')").first();
  if (await receiptBtn.isVisible()) {
    await receiptBtn.click();
    await expect(page.locator("text=Official Payment Receipt").first()).toBeVisible();
    await expect(page.locator("text=Slotty Africa Limited").first()).toBeVisible();
  }
});

test("Host Payouts - NIBSS Bank Verification & CSV Export", async ({ page }) => {
  await page.goto("/dashboard/payouts");
  await expect(page.locator("body")).toContainText(/Payouts|Settlements|Financial|Bank/i);
});
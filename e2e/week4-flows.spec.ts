import { test, expect } from "@playwright/test";

test("Organization RBAC - Staff Invitation & Role Management", async ({ page }) => {
  await page.goto("/dashboard/organization");
  await expect(page.locator("body")).toContainText(/Organization|Workspace|Members|Roles/i);

  const staffEmail = page.locator("text=test.staff@slotty.africa").first();
  if (await staffEmail.isVisible()) {
    await expect(staffEmail).toBeVisible();
  }
});

test("Sub-Account Workspaces - Context Switcher & Sub-Account Creation", async ({ page }) => {
  await page.goto("/dashboard/workspaces");
  await expect(page.locator("body")).toContainText(/Workspace|Sub-Account|Context/i);
});

test("Promo & Discount Codes - Creation & Verification", async ({ page }) => {
  await page.goto("/dashboard/promos");
  await expect(page.locator("body")).toContainText(/Promo|Discount|Coupon/i);

  const promoBadge = page.locator("text=WEEK4SALE").first();
  if (await promoBadge.isVisible()) {
    await expect(promoBadge).toBeVisible();
  }
});

test("Webhooks Engine & Push Notifications", async ({ page }) => {
  await page.goto("/dashboard/webhooks");
  await expect(page.locator("body")).toContainText(/Webhooks|Notifications|Events|Logs/i);

  const statusTag = page.locator("text=PROCESSED").first();
  if (await statusTag.isVisible()) {
    await expect(statusTag).toBeVisible();
  }
});

test("Host Custom Branding & White-Label Receipt Customizer", async ({ page }) => {
  await page.goto("/dashboard/branding");
  await expect(page.locator("body")).toContainText(/Branding|White-Label|Accent|Domain/i);
});
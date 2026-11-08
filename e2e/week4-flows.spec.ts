import { test, expect } from "@playwright/test";

test("Organization RBAC - Staff Invitation & Role Management", async ({ page }) => {
  await page.goto("/dashboard/organization");

  await expect(page.locator("h1")).toContainText("Workspace");
  await expect(page.locator("text=Invite Team Member")).toBeVisible();

  // 1. Fill and submit staff invitation form
  await page.fill('input[type="email"]', "test.staff@slotty.africa");
  await page.selectOption("select", "FINANCE");
  await page.click('button:has-text("Send Staff Invite")');

  // 2. Verify invitation appears in pending list
  await expect(page.locator("text=Pending Invitations")).toBeVisible();
  await expect(page.locator("text=test.staff@slotty.africa")).toBeVisible();
});

test("Sub-Account Workspaces - Context Switcher & Sub-Account Creation", async ({ page }) => {
  await page.goto("/dashboard/workspaces");

  await expect(page.locator("h1")).toContainText("Sub-Accounts & Organizer Workspaces");

  // 1. Open create workspace modal
  await page.click('button:has-text("Create Sub-Account")');
  await expect(page.locator("text=New Sub-Account Workspace")).toBeVisible();

  // 2. Create new sub-account brand
  await page.fill('input[placeholder*="Abuja Tech Conclave"]', "Lagos Beach Carnival");
  await page.fill('input[placeholder*="Annual Tech Conference"]', "Seasonal Beach Music Festival");
  await page.click('button:has-text("Create & Switch Workspace")');

  // 3. Verify active workspace switches to newly created brand
  await expect(page.locator("h2")).toContainText("Lagos Beach Carnival");
});

test("Promo & Discount Codes - Creation & Verification", async ({ page }) => {
  await page.goto("/dashboard/promos");

  await expect(page.locator("h1")).toContainText("Promo Codes & Flash Sales");

  // 1. Open promo creation modal
  await page.click('button:has-text("Create Discount Code")');
  await expect(page.locator("text=Create Promotional Code")).toBeVisible();

  // 2. Create custom code
  await page.fill('input[placeholder*="LAGOS2026"]', "WEEK4SALE");
  await page.fill('input[placeholder="15"]', "25");
  await page.click('button:has-text("Publish Discount Code")');

  // 3. Verify promo code displays in active list
  await expect(page.locator("text=WEEK4SALE")).toBeVisible();
  await expect(page.locator("text=25% OFF")).toBeVisible();
});

test("Webhooks Engine & Push Notifications", async ({ page }) => {
  await page.goto("/dashboard/webhooks");

  await expect(page.locator("h1")).toContainText("Real-Time Webhooks & Push Notifications");

  // 1. Simulate Paystack charge.success webhook event
  await page.click('button:has-text("Simulate Paystack Event")');

  // 2. Verify incoming webhook delivery log
  await expect(page.locator("text=charge.success")).toBeVisible();
  await expect(page.locator("text=PROCESSED")).toBeVisible();
});

test("Host Custom Branding & White-Label Receipt Customizer", async ({ page }) => {
  await page.goto("/dashboard/branding");

  await expect(page.locator("h1")).toContainText("Host Custom Branding & White-Label Setup");

  // 1. Change brand accent color swatch
  await page.click('button:has-text("Royal Purple")');

  // 2. Update custom receipt header
  await page.fill('input[value*="Official Ticket Pass"]', "Exclusive VIP Pass & Receipt");
  await page.click('button:has-text("Save Custom Branding Settings")');

  // 3. Verify live preview updates text
  await expect(page.locator("text=Exclusive VIP Pass & Receipt")).toBeVisible();
});
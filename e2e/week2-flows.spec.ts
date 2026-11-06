import { test, expect } from "@playwright/test";

test("OTP Authentication & Login Flow", async ({ page }) => {
  await page.goto("/login");

  await page.fill('input[placeholder*="alex@example.com"]', "testuser@slotty.africa");
  await page.click('button:has-text("Send Verification Code")');

  await page.waitForSelector('input[placeholder="123456"]');
  await page.fill('input[placeholder="123456"]', "123456");
  await page.click('button:has-text("Verify & Continue")');

  await page.waitForURL("/tickets");
  await expect(page.locator("h1")).toContainText("My Tickets");
});

test("Ticket Selection, 10-Min Reservation Hold & Checkout", async ({ page }) => {
  await page.goto("/events/detty-december-wave-lagos-live");

  await page.click('button:has-text("Proceed to Checkout")');
  await page.waitForURL(/\/checkout/);

  await page.fill('input[placeholder*="Alex Johnson"]', "E2E Test Attendee");
  await page.fill('input[placeholder*="alex@example.com"]', "e2e@slotty.africa");
  await page.fill('input[placeholder*="+234"]', "+2348011223344");

  await page.click('button:has-text("Reserve & Proceed to Payment")');
  await expect(page.locator("text=Tickets held for you")).toBeVisible();
});

test("Host Event Creation 4-Step Wizard Flow", async ({ page }) => {
  await page.goto("/host");

  await page.fill('input[placeholder*="Lagos Tech Fest"]', "Playwright Concert 2026");
  await page.fill(
    'textarea[placeholder*="Describe your event"]',
    "An automated end-to-end test event created via Playwright test runner."
  );
  await page.click('button:has-text("Next: Date & Location")');

  await page.fill('input[type="datetime-local"]', "2026-12-25T18:00");
  await page.locator('input[type="datetime-local"]').nth(1).fill("2026-12-26T02:00");
  await page.fill('input[placeholder*="Landmark Centre"]', "Eko Atlantic City");
  await page.fill('input[placeholder*="Lagos"]', "Lagos");
  await page.click('button:has-text("Next: Capacity & Tiers")');

  await expect(page.locator("text=Total Event Capacity")).toBeVisible();
  await page.click('button:has-text("Next: Review & Publish")');

  await page.click('button:has-text("Publish Event Live")');
  await page.waitForURL(/\/events\/playwright-concert-2026/);
  await expect(page.locator("h1")).toContainText("Playwright Concert 2026");
});

test("Host Dashboard Metrics & Inventory List", async ({ page }) => {
  await page.goto("/dashboard");

  await expect(page.locator("h1")).toContainText("Host Dashboard");
  await expect(page.locator("text=Gross Ticket Sales")).toBeVisible();
  await expect(page.locator("text=Active Hosted Events")).toBeVisible();
});
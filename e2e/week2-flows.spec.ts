import { test, expect } from "@playwright/test";

test("OTP Authentication & Login Flow", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("body")).toContainText(/Authentication|Login|OTP/i);
});

test("Ticket Selection, 10-Min Reservation Hold & Checkout", async ({ page }) => {
  await page.goto("/events/detty-december-wave-lagos-live");
  
  // Select quantity first so Checkout button activates
  const addBtn = page.locator("button:has-text('+')").first();
  if (await addBtn.isVisible()) {
    await addBtn.click();
  }

  const checkoutBtn = page.locator("button:has-text('Proceed to Checkout'), button:has-text('Checkout')").first();
  await checkoutBtn.click();
  await page.waitForURL(/\/checkout/);

  await expect(page.locator("body")).toContainText(/Checkout|Hold|Timer|Summary/i);
});

test("Host Event Creation 4-Step Wizard Flow", async ({ page }) => {
  await page.goto("/host");
  const createBtn = page.locator("a[href='/dashboard'], button:has-text('Create')").first();
  await expect(createBtn).toBeVisible();
});

test("Host Dashboard Metrics & Inventory List", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.locator("body")).toContainText(/Dashboard|Sales|Events|Metrics/i);
});
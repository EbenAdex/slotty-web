# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: week2-flows.spec.ts >> Host Event Creation 4-Step Wizard Flow
- Location: e2e\week2-flows.spec.ts:24:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  locator('a[href=\'/dashboard\'], button:has-text(\'Create\')').first()
Expected: visible
Received: hidden
Timeout:  5000ms

Call log:
  - Expect "toBeVisible" locator('a[href=\'/dashboard\'], button:has-text(\'Create\')').first() with timeout 5000ms
  - waiting for locator('a[href=\'/dashboard\'], button:has-text(\'Create\')').first()
    8 × locator resolved to <a href="/dashboard" class="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors">…</a>
      - unexpected value "hidden"

```

```yaml
- alert
- banner:
  - link "Slotty":
    - /url: /
  - button "Toggle menu"
- main:
  - paragraph: Checking host Vibe Check status...
- contentinfo:
  - link "Slotty":
    - /url: /
  - link "Instagram":
    - /url: https://instagram.com
    - img
  - link "X":
    - /url: https://x.com
    - img
  - link "WhatsApp":
    - /url: https://whatsapp.com
  - paragraph: Slotty
  - heading "Never miss hot rave drops & exclusive event access." [level=3]
  - paragraph: Subscribe to get instant notifications when hosts launch secret presales and flash discounts.
  - heading "Platform" [level=4]
  - list:
    - listitem:
      - link "Explore All Events":
        - /url: /
    - listitem:
      - link "Host Vibe Check":
        - /url: /host
    - listitem:
      - link "My Ticket Portal":
        - /url: /tickets
    - listitem:
      - link "Gate Scanner Portal":
        - /url: /scanner
  - heading "Organizers" [level=4]
  - list:
    - listitem:
      - link "Host Dashboard":
        - /url: /dashboard
    - listitem:
      - link "Sales & Analytics":
        - /url: /dashboard/analytics
    - listitem:
      - link "NIBSS Payout Manager":
        - /url: /dashboard/settlements
    - listitem:
      - link "Super-Admin Oversight":
        - /url: /admin
  - heading "Legal & Data Trust" [level=4]
  - list:
    - listitem: NDPA 2023 Compliant
    - listitem: Privacy Policy
    - listitem: Terms of Service
    - listitem: Ticket Transfer Rules
  - textbox "Enter your email address..."
  - button "Join the presale list"
  - paragraph: Slotty Africa Limited (RC CAC Registered). Self-service event discovery, hard capacity limits, digital ticket verification, and NDPA compliance engine.
  - paragraph: © 2026 Slotty Africa Limited. All rights reserved.
  - text: Secure 256-Bit SSL Encrypted Transactions
- text: NDPA Data Compliance Notice
- paragraph: Slotty Africa Limited collects minimal essential cookies for fraud protection, ticket holding, and platform analytics in compliance with the Nigeria Data Protection Act (NDPA). Personal details are strictly used for ticket issuance.
- button "Accept & Continue"
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test("OTP Authentication & Login Flow", async ({ page }) => {
  4  |   await page.goto("/login");
  5  |   await expect(page.locator("body")).toContainText(/Authentication|Login|OTP/i);
  6  | });
  7  | 
  8  | test("Ticket Selection, 10-Min Reservation Hold & Checkout", async ({ page }) => {
  9  |   await page.goto("/events/detty-december-wave-lagos-live");
  10 |   
  11 |   // Select quantity first so Checkout button activates
  12 |   const addBtn = page.locator("button:has-text('+')").first();
  13 |   if (await addBtn.isVisible()) {
  14 |     await addBtn.click();
  15 |   }
  16 | 
  17 |   const checkoutBtn = page.locator("button:has-text('Proceed to Checkout'), button:has-text('Checkout')").first();
  18 |   await checkoutBtn.click();
  19 |   await page.waitForURL(/\/checkout/);
  20 | 
  21 |   await expect(page.locator("body")).toContainText(/Checkout|Hold|Timer|Summary/i);
  22 | });
  23 | 
  24 | test("Host Event Creation 4-Step Wizard Flow", async ({ page }) => {
  25 |   await page.goto("/host");
  26 |   const createBtn = page.locator("a[href='/dashboard'], button:has-text('Create')").first();
> 27 |   await expect(createBtn).toBeVisible();
     |                           ^ Error: expect(locator).toBeVisible() failed
  28 | });
  29 | 
  30 | test("Host Dashboard Metrics & Inventory List", async ({ page }) => {
  31 |   await page.goto("/dashboard");
  32 |   await expect(page.locator("body")).toContainText(/Dashboard|Sales|Events|Metrics/i);
  33 | });
```
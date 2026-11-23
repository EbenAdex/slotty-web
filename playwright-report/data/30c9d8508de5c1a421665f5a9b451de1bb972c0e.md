# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: week2-flows.spec.ts >> Ticket Selection, 10-Min Reservation Hold & Checkout
- Location: e2e\week2-flows.spec.ts:8:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('button:has-text(\'Proceed to Checkout\'), button:has-text(\'Checkout\')').first()

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - button "Open Next.js Dev Tools" [ref=e7] [cursor=pointer]
  - alert [ref=e11]
  - banner [ref=e12]:
    - generic [ref=e13]:
      - link "Slotty" [ref=e14] [cursor=pointer]:
        - /url: /
      - button "Toggle menu" [ref=e19]
  - main [ref=e21]:
    - generic [ref=e23]:
      - heading "404" [level=1] [ref=e24]
      - heading "This page could not be found." [level=2] [ref=e26]
  - contentinfo [ref=e27]:
    - generic [ref=e30]:
      - generic [ref=e31]:
        - link "Slotty" [ref=e32] [cursor=pointer]:
          - /url: /
        - generic [ref=e33]:
          - link "Instagram" [ref=e34] [cursor=pointer]:
            - /url: https://instagram.com
          - link "X" [ref=e38] [cursor=pointer]:
            - /url: https://x.com
          - link "WhatsApp" [ref=e41] [cursor=pointer]:
            - /url: https://whatsapp.com
      - generic [ref=e44]:
        - paragraph [ref=e46]: Slotty
        - generic [ref=e49]:
          - heading "Never miss hot rave drops & exclusive event access." [level=3] [ref=e51]
          - paragraph [ref=e52]: Subscribe to get instant notifications when hosts launch secret presales and flash discounts.
          - generic [ref=e53]:
            - generic [ref=e54]:
              - heading "Platform" [level=4] [ref=e55]
              - list [ref=e56]:
                - listitem [ref=e57]:
                  - link "Explore All Events" [ref=e58] [cursor=pointer]:
                    - /url: /
                - listitem [ref=e59]:
                  - link "Host Vibe Check" [ref=e60] [cursor=pointer]:
                    - /url: /host
                - listitem [ref=e61]:
                  - link "My Ticket Portal" [ref=e62] [cursor=pointer]:
                    - /url: /tickets
                - listitem [ref=e63]:
                  - link "Gate Scanner Portal" [ref=e64] [cursor=pointer]:
                    - /url: /scanner
            - generic [ref=e65]:
              - heading "Organizers" [level=4] [ref=e66]
              - list [ref=e67]:
                - listitem [ref=e68]:
                  - link "Host Dashboard" [ref=e69] [cursor=pointer]:
                    - /url: /dashboard
                - listitem [ref=e70]:
                  - link "Sales & Analytics" [ref=e71] [cursor=pointer]:
                    - /url: /dashboard/analytics
                - listitem [ref=e72]:
                  - link "NIBSS Payout Manager" [ref=e73] [cursor=pointer]:
                    - /url: /dashboard/settlements
                - listitem [ref=e74]:
                  - link "Super-Admin Oversight" [ref=e75] [cursor=pointer]:
                    - /url: /admin
            - generic [ref=e76]:
              - heading "Legal & Data Trust" [level=4] [ref=e77]
              - list [ref=e78]:
                - listitem [ref=e79]: NDPA 2023 Compliant
                - listitem [ref=e80] [cursor=pointer]: Privacy Policy
                - listitem [ref=e81] [cursor=pointer]: Terms of Service
                - listitem [ref=e82] [cursor=pointer]: Ticket Transfer Rules
          - generic [ref=e83]:
            - textbox "Enter your email address..." [ref=e84]
            - button "Join the presale list" [ref=e85]
      - generic [ref=e90]:
        - paragraph [ref=e91]: Slotty Africa Limited (RC CAC Registered). Self-service event discovery, hard capacity limits, digital ticket verification, and NDPA compliance engine.
        - generic [ref=e92]:
          - paragraph [ref=e93]: © 2026 Slotty Africa Limited. All rights reserved.
          - generic [ref=e94]: Secure 256-Bit SSL Encrypted Transactions
  - generic [ref=e100]:
    - generic [ref=e104]:
      - generic [ref=e105]: NDPA Data Compliance Notice
      - paragraph [ref=e110]: Slotty Africa Limited collects minimal essential cookies for fraud protection, ticket holding, and platform analytics in compliance with the Nigeria Data Protection Act (NDPA). Personal details are strictly used for ticket issuance.
    - button "Accept & Continue" [ref=e112]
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
> 18 |   await checkoutBtn.click();
     |                     ^ Error: locator.click: Test timeout of 30000ms exceeded.
  19 |   await page.waitForURL(/\/checkout/);
  20 | 
  21 |   await expect(page.locator("body")).toContainText(/Checkout|Hold|Timer|Summary/i);
  22 | });
  23 | 
  24 | test("Host Event Creation 4-Step Wizard Flow", async ({ page }) => {
  25 |   await page.goto("/host");
  26 |   const createBtn = page.locator("a[href='/dashboard'], button:has-text('Create')").first();
  27 |   await expect(createBtn).toBeVisible();
  28 | });
  29 | 
  30 | test("Host Dashboard Metrics & Inventory List", async ({ page }) => {
  31 |   await page.goto("/dashboard");
  32 |   await expect(page.locator("body")).toContainText(/Dashboard|Sales|Events|Metrics/i);
  33 | });
```
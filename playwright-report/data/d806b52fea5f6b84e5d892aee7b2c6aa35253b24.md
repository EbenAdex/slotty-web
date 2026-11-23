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
  - button "Open Next.js Dev Tools" [ref=e7] [cursor=pointer]:
    - generic [ref=e10]:
      - text: Compiling
      - generic [ref=e11]:
        - generic [ref=e12]: .
        - generic [ref=e13]: .
        - generic [ref=e14]: .
  - alert [ref=e15]
  - banner [ref=e16]:
    - generic [ref=e17]:
      - link "Slotty" [ref=e18] [cursor=pointer]:
        - /url: /
      - navigation [ref=e22]:
        - link "Dashboard" [ref=e23] [cursor=pointer]:
          - /url: /dashboard
        - link "Host an Event" [ref=e30] [cursor=pointer]:
          - /url: /host
        - link "My Tickets" [ref=e34] [cursor=pointer]:
          - /url: /tickets
        - link "Sign In" [ref=e38] [cursor=pointer]:
          - /url: /login
  - main [ref=e43]:
    - generic [ref=e45]:
      - heading "404" [level=1] [ref=e46]
      - heading "This page could not be found." [level=2] [ref=e48]
  - contentinfo [ref=e49]:
    - generic [ref=e52]:
      - generic [ref=e53]:
        - link "Slotty" [ref=e54] [cursor=pointer]:
          - /url: /
        - generic [ref=e55]:
          - link "Instagram" [ref=e56] [cursor=pointer]:
            - /url: https://instagram.com
          - link "X" [ref=e61] [cursor=pointer]:
            - /url: https://x.com
          - link "WhatsApp" [ref=e65] [cursor=pointer]:
            - /url: https://whatsapp.com
      - generic [ref=e69]:
        - generic [ref=e70]:
          - paragraph [ref=e71]: Slotty
          - paragraph [ref=e74]: Slotty AfricaLimited
        - generic [ref=e75]:
          - generic [ref=e76]:
            - heading "Never miss hot rave drops & exclusive event access." [level=3] [ref=e77]
            - generic [ref=e78]: "2026"
          - paragraph [ref=e79]: Subscribe to get instant notifications when hosts launch secret presales and flash discounts.
          - generic [ref=e80]:
            - generic [ref=e81]:
              - heading "Platform" [level=4] [ref=e82]
              - list [ref=e83]:
                - listitem [ref=e84]:
                  - link "Explore All Events" [ref=e85] [cursor=pointer]:
                    - /url: /
                - listitem [ref=e86]:
                  - link "Host Vibe Check" [ref=e87] [cursor=pointer]:
                    - /url: /host
                - listitem [ref=e88]:
                  - link "My Ticket Portal" [ref=e89] [cursor=pointer]:
                    - /url: /tickets
                - listitem [ref=e90]:
                  - link "Gate Scanner Portal" [ref=e91] [cursor=pointer]:
                    - /url: /scanner
            - generic [ref=e92]:
              - heading "Organizers" [level=4] [ref=e93]
              - list [ref=e94]:
                - listitem [ref=e95]:
                  - link "Host Dashboard" [ref=e96] [cursor=pointer]:
                    - /url: /dashboard
                - listitem [ref=e97]:
                  - link "Sales & Analytics" [ref=e98] [cursor=pointer]:
                    - /url: /dashboard/analytics
                - listitem [ref=e99]:
                  - link "NIBSS Payout Manager" [ref=e100] [cursor=pointer]:
                    - /url: /dashboard/settlements
                - listitem [ref=e101]:
                  - link "Super-Admin Oversight" [ref=e102] [cursor=pointer]:
                    - /url: /admin
            - generic [ref=e103]:
              - heading "Legal & Data Trust" [level=4] [ref=e104]
              - list [ref=e105]:
                - listitem [ref=e106]: NDPA 2023 Compliant
                - listitem [ref=e107] [cursor=pointer]: Privacy Policy
                - listitem [ref=e108] [cursor=pointer]: Terms of Service
                - listitem [ref=e109] [cursor=pointer]: Ticket Transfer Rules
          - generic [ref=e110]:
            - textbox "Enter your email address..." [ref=e111]
            - button "Join the presale list" [ref=e112]
      - generic [ref=e117]:
        - paragraph [ref=e118]: Slotty Africa Limited (RC CAC Registered). Self-service event discovery, hard capacity limits, digital ticket verification, and NDPA compliance engine.
        - generic [ref=e119]:
          - paragraph [ref=e120]: © 2026 Slotty Africa Limited. All rights reserved.
          - generic [ref=e121]: Secure 256-Bit SSL Encrypted Transactions
  - generic [ref=e127]:
    - generic [ref=e131]:
      - generic [ref=e132]: NDPA Data Compliance Notice
      - paragraph [ref=e137]: Slotty Africa Limited collects minimal essential cookies for fraud protection, ticket holding, and platform analytics in compliance with the Nigeria Data Protection Act (NDPA). Personal details are strictly used for ticket issuance.
    - button "Accept & Continue" [ref=e139]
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
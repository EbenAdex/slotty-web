# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: checkout.spec.ts >> Ticket Checkout Flow >> allows selecting tickets and navigates to hold timer checkout
- Location: e2e\checkout.spec.ts:4:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('button:has-text(\'+\')').first()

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
    - generic [ref=e22]:
      - generic [ref=e23]:
        - img "Abuja Tech & Startup Conclave" [ref=e24]
        - generic [ref=e26]:
          - generic [ref=e27]: Tech & Business
          - heading "Abuja Tech & Startup Conclave" [level=1] [ref=e28]
      - generic [ref=e29]:
        - generic [ref=e31]:
          - heading "About This Event" [level=2] [ref=e32]
          - paragraph [ref=e33]: Pan-African technology showcase bringing founders, venture capitalists, and product engineers together.
          - generic [ref=e34]:
            - generic [ref=e35]: Sat, 28 Nov 2026, 01:00
            - generic [ref=e39]: International Conference Centre, Abuja
            - generic [ref=e44]:
              - generic [ref=e49]:
                - text: Hosted by
                - strong [ref=e50]: TechHub Africa
              - generic "Verified Host" [ref=e51]
        - generic [ref=e56]:
          - generic [ref=e57]:
            - generic [ref=e58]:
              - heading "Choose Your Ticket" [level=2] [ref=e59]
              - paragraph [ref=e60]: Capacity limits strictly enforced by Slotty Gate Engine.
            - generic [ref=e61]: 10-Min Hold
          - generic [ref=e66]:
            - generic [ref=e67]:
              - generic [ref=e69]:
                - generic [ref=e70]:
                  - generic [ref=e71]:
                    - generic [ref=e72]: TICKET PASS
                    - generic [ref=e73]: 450 SPOTS LEFT
                  - heading "Delegate Pass" [level=3] [ref=e74]
                  - paragraph [ref=e75]: Access to all keynote stages and exhibition halls.
                - generic [ref=e76]:
                  - generic [ref=e77]: ₦20,000
                  - text: Per Ticket
              - generic [ref=e82]:
                - generic [ref=e83]: VERIFIED QR PASS
                - generic [ref=e87]:
                  - button [disabled] [ref=e88]
                  - generic [ref=e90]: "0"
                  - button [ref=e91]
            - generic [ref=e93]:
              - generic [ref=e95]:
                - generic [ref=e96]:
                  - generic [ref=e97]:
                    - generic [ref=e98]: TICKET PASS
                    - generic [ref=e99]: 160 SPOTS LEFT
                  - heading "Executive Investor Pass" [level=3] [ref=e100]
                  - paragraph [ref=e101]: Includes VIP networking lunch and founder roundtable pitch sessions.
                - generic [ref=e102]:
                  - generic [ref=e103]: ₦75,000
                  - text: Per Ticket
              - generic [ref=e108]:
                - generic [ref=e109]: VERIFIED QR PASS
                - generic [ref=e113]:
                  - button [disabled] [ref=e114]
                  - generic [ref=e116]: "0"
                  - button [ref=e117]
  - contentinfo [ref=e119]:
    - generic [ref=e122]:
      - generic [ref=e123]:
        - link "Slotty" [ref=e124] [cursor=pointer]:
          - /url: /
        - generic [ref=e125]:
          - link "Instagram" [ref=e126] [cursor=pointer]:
            - /url: https://instagram.com
          - link "X" [ref=e130] [cursor=pointer]:
            - /url: https://x.com
          - link "WhatsApp" [ref=e133] [cursor=pointer]:
            - /url: https://whatsapp.com
      - generic [ref=e136]:
        - paragraph [ref=e138]: Slotty
        - generic [ref=e141]:
          - heading "Never miss hot rave drops & exclusive event access." [level=3] [ref=e143]
          - paragraph [ref=e144]: Subscribe to get instant notifications when hosts launch secret presales and flash discounts.
          - generic [ref=e145]:
            - generic [ref=e146]:
              - heading "Platform" [level=4] [ref=e147]
              - list [ref=e148]:
                - listitem [ref=e149]:
                  - link "Explore All Events" [ref=e150] [cursor=pointer]:
                    - /url: /
                - listitem [ref=e151]:
                  - link "Host Vibe Check" [ref=e152] [cursor=pointer]:
                    - /url: /host
                - listitem [ref=e153]:
                  - link "My Ticket Portal" [ref=e154] [cursor=pointer]:
                    - /url: /tickets
                - listitem [ref=e155]:
                  - link "Gate Scanner Portal" [ref=e156] [cursor=pointer]:
                    - /url: /scanner
            - generic [ref=e157]:
              - heading "Organizers" [level=4] [ref=e158]
              - list [ref=e159]:
                - listitem [ref=e160]:
                  - link "Host Dashboard" [ref=e161] [cursor=pointer]:
                    - /url: /dashboard
                - listitem [ref=e162]:
                  - link "Sales & Analytics" [ref=e163] [cursor=pointer]:
                    - /url: /dashboard/analytics
                - listitem [ref=e164]:
                  - link "NIBSS Payout Manager" [ref=e165] [cursor=pointer]:
                    - /url: /dashboard/settlements
                - listitem [ref=e166]:
                  - link "Super-Admin Oversight" [ref=e167] [cursor=pointer]:
                    - /url: /admin
            - generic [ref=e168]:
              - heading "Legal & Data Trust" [level=4] [ref=e169]
              - list [ref=e170]:
                - listitem [ref=e171]: NDPA 2023 Compliant
                - listitem [ref=e172] [cursor=pointer]: Privacy Policy
                - listitem [ref=e173] [cursor=pointer]: Terms of Service
                - listitem [ref=e174] [cursor=pointer]: Ticket Transfer Rules
          - generic [ref=e175]:
            - textbox "Enter your email address..." [ref=e176]
            - button "Join the presale list" [ref=e177]
      - generic [ref=e182]:
        - paragraph [ref=e183]: Slotty Africa Limited (RC CAC Registered). Self-service event discovery, hard capacity limits, digital ticket verification, and NDPA compliance engine.
        - generic [ref=e184]:
          - paragraph [ref=e185]: © 2026 Slotty Africa Limited. All rights reserved.
          - generic [ref=e186]: Secure 256-Bit SSL Encrypted Transactions
  - generic [ref=e192]:
    - generic [ref=e196]:
      - generic [ref=e197]: NDPA Data Compliance Notice
      - paragraph [ref=e202]: Slotty Africa Limited collects minimal essential cookies for fraud protection, ticket holding, and platform analytics in compliance with the Nigeria Data Protection Act (NDPA). Personal details are strictly used for ticket issuance.
    - button "Accept & Continue" [ref=e204]
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test.describe("Ticket Checkout Flow", () => {
  4  |   test("allows selecting tickets and navigates to hold timer checkout", async ({ page }) => {
  5  |     // 1. Visit event details page
  6  |     await page.goto("/events/abuja-tech-conclave-2026");
  7  |     await expect(page.locator("h1")).toContainText(/Abuja Tech/i);
  8  | 
  9  |     // 2. Select VIP Ticket quantity
  10 |     const vipAddBtn = page.locator("button:has-text('+')").first();
> 11 |     await vipAddBtn.click();
     |                     ^ Error: locator.click: Test timeout of 30000ms exceeded.
  12 | 
  13 |     // 3. Click Checkout CTA
  14 |     const checkoutBtn = page.locator("button:has-text('Proceed to Checkout'), button:has-text('Checkout')").first();
  15 |     await expect(checkoutBtn).toBeEnabled();
  16 |     await checkoutBtn.click();
  17 | 
  18 |     // 4. Verify redirected to checkout route with timer
  19 |     await expect(page).toHaveURL(/\/checkout/);
  20 |     await expect(page.locator("text=/\\d{2}:\\d{2}/")).toBeVisible();
  21 |   });
  22 | });
```
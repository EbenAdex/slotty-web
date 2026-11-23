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
      - navigation [ref=e18]:
        - link "Dashboard" [ref=e19] [cursor=pointer]:
          - /url: /dashboard
        - link "Host an Event" [ref=e26] [cursor=pointer]:
          - /url: /host
        - link "My Tickets" [ref=e30] [cursor=pointer]:
          - /url: /tickets
        - link "Sign In" [ref=e34] [cursor=pointer]:
          - /url: /login
  - main [ref=e39]:
    - generic [ref=e40]:
      - generic [ref=e41]:
        - img "Abuja Tech & Startup Conclave" [ref=e42]
        - generic [ref=e44]:
          - generic [ref=e45]: Tech & Business
          - heading "Abuja Tech & Startup Conclave" [level=1] [ref=e46]
      - generic [ref=e47]:
        - generic [ref=e49]:
          - heading "About This Event" [level=2] [ref=e50]
          - paragraph [ref=e51]: Pan-African technology showcase bringing founders, venture capitalists, and product engineers together.
          - generic [ref=e52]:
            - generic [ref=e53]: Sat, 28 Nov 2026, 01:00
            - generic [ref=e57]: International Conference Centre, Abuja
            - generic [ref=e62]:
              - generic [ref=e67]:
                - text: Hosted by
                - strong [ref=e68]: TechHub Africa
              - generic "Verified Host" [ref=e69]
        - generic [ref=e74]:
          - generic [ref=e75]:
            - generic [ref=e76]:
              - heading "Choose Your Ticket" [level=2] [ref=e77]
              - paragraph [ref=e78]: Capacity limits strictly enforced by Slotty Gate Engine.
            - generic [ref=e79]: 10-Min Hold
          - generic [ref=e84]:
            - generic [ref=e85]:
              - generic [ref=e87]:
                - generic [ref=e88]:
                  - generic [ref=e89]:
                    - generic [ref=e90]: TICKET PASS
                    - generic [ref=e91]: 450 SPOTS LEFT
                  - heading "Delegate Pass" [level=3] [ref=e92]
                  - paragraph [ref=e93]: Access to all keynote stages and exhibition halls.
                - generic [ref=e94]:
                  - generic [ref=e95]: ₦20,000
                  - text: Per Ticket
              - generic [ref=e100]:
                - generic [ref=e101]: VERIFIED QR PASS
                - generic [ref=e105]:
                  - button [disabled] [ref=e106]
                  - generic [ref=e108]: "0"
                  - button [ref=e109]
            - generic [ref=e111]:
              - generic [ref=e113]:
                - generic [ref=e114]:
                  - generic [ref=e115]:
                    - generic [ref=e116]: TICKET PASS
                    - generic [ref=e117]: 160 SPOTS LEFT
                  - heading "Executive Investor Pass" [level=3] [ref=e118]
                  - paragraph [ref=e119]: Includes VIP networking lunch and founder roundtable pitch sessions.
                - generic [ref=e120]:
                  - generic [ref=e121]: ₦75,000
                  - text: Per Ticket
              - generic [ref=e126]:
                - generic [ref=e127]: VERIFIED QR PASS
                - generic [ref=e131]:
                  - button [disabled] [ref=e132]
                  - generic [ref=e134]: "0"
                  - button [ref=e135]
  - contentinfo [ref=e137]:
    - generic [ref=e140]:
      - generic [ref=e141]:
        - link "Slotty" [ref=e142] [cursor=pointer]:
          - /url: /
        - generic [ref=e143]:
          - link "Instagram" [ref=e144] [cursor=pointer]:
            - /url: https://instagram.com
          - link "X" [ref=e149] [cursor=pointer]:
            - /url: https://x.com
          - link "WhatsApp" [ref=e153] [cursor=pointer]:
            - /url: https://whatsapp.com
      - generic [ref=e157]:
        - generic [ref=e158]:
          - paragraph [ref=e159]: Slotty
          - paragraph [ref=e162]: Slotty AfricaLimited
        - generic [ref=e163]:
          - generic [ref=e164]:
            - heading "Never miss hot rave drops & exclusive event access." [level=3] [ref=e165]
            - generic [ref=e166]: "2026"
          - paragraph [ref=e167]: Subscribe to get instant notifications when hosts launch secret presales and flash discounts.
          - generic [ref=e168]:
            - generic [ref=e169]:
              - heading "Platform" [level=4] [ref=e170]
              - list [ref=e171]:
                - listitem [ref=e172]:
                  - link "Explore All Events" [ref=e173] [cursor=pointer]:
                    - /url: /
                - listitem [ref=e174]:
                  - link "Host Vibe Check" [ref=e175] [cursor=pointer]:
                    - /url: /host
                - listitem [ref=e176]:
                  - link "My Ticket Portal" [ref=e177] [cursor=pointer]:
                    - /url: /tickets
                - listitem [ref=e178]:
                  - link "Gate Scanner Portal" [ref=e179] [cursor=pointer]:
                    - /url: /scanner
            - generic [ref=e180]:
              - heading "Organizers" [level=4] [ref=e181]
              - list [ref=e182]:
                - listitem [ref=e183]:
                  - link "Host Dashboard" [ref=e184] [cursor=pointer]:
                    - /url: /dashboard
                - listitem [ref=e185]:
                  - link "Sales & Analytics" [ref=e186] [cursor=pointer]:
                    - /url: /dashboard/analytics
                - listitem [ref=e187]:
                  - link "NIBSS Payout Manager" [ref=e188] [cursor=pointer]:
                    - /url: /dashboard/settlements
                - listitem [ref=e189]:
                  - link "Super-Admin Oversight" [ref=e190] [cursor=pointer]:
                    - /url: /admin
            - generic [ref=e191]:
              - heading "Legal & Data Trust" [level=4] [ref=e192]
              - list [ref=e193]:
                - listitem [ref=e194]: NDPA 2023 Compliant
                - listitem [ref=e195] [cursor=pointer]: Privacy Policy
                - listitem [ref=e196] [cursor=pointer]: Terms of Service
                - listitem [ref=e197] [cursor=pointer]: Ticket Transfer Rules
          - generic [ref=e198]:
            - textbox "Enter your email address..." [ref=e199]
            - button "Join the presale list" [ref=e200]
      - generic [ref=e205]:
        - paragraph [ref=e206]: Slotty Africa Limited (RC CAC Registered). Self-service event discovery, hard capacity limits, digital ticket verification, and NDPA compliance engine.
        - generic [ref=e207]:
          - paragraph [ref=e208]: © 2026 Slotty Africa Limited. All rights reserved.
          - generic [ref=e209]: Secure 256-Bit SSL Encrypted Transactions
  - generic [ref=e215]:
    - generic [ref=e219]:
      - generic [ref=e220]: NDPA Data Compliance Notice
      - paragraph [ref=e225]: Slotty Africa Limited collects minimal essential cookies for fraud protection, ticket holding, and platform analytics in compliance with the Nigeria Data Protection Act (NDPA). Personal details are strictly used for ticket issuance.
    - button "Accept & Continue" [ref=e227]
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
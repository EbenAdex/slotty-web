import type { Metadata } from "next";
import { LegalLayout, type Section } from "@/components/legal/LegalLayout";

export const metadata: Metadata = {
  title: "Privacy Policy | Slotty",
  description:
    "How Slotty Africa Limited collects, uses and protects your personal data under the Nigeria Data Protection Act 2023.",
};

// Fill these in before launch.
const EFFECTIVE = "20 November 2026";
const UPDATED = "20 November 2026";

const keyPoints = [
  { topic: "Who we are", text: "Slotty Africa Limited runs Slotty, an online ticketing platform." },
  {
    topic: "What we collect",
    text: "Your name, email, phone number, tickets, payment references and device data. Hosts also give us ID and bank details.",
  },
  {
    topic: "Why",
    text: "To sell you tickets, keep the platform safe, follow the law and, only if you agree, send you offers.",
  },
  {
    topic: "Card details",
    text: "We never see or store your card number. Our payment partner handles it.",
  },
  {
    topic: "Who sees it",
    text: "The Host of an event you book, our service providers and, where the law requires, regulators. We do not sell your data.",
  },
  {
    topic: "Your rights",
    text: "You can ask to see, fix, delete or move your data, and say no to marketing at any time. Use <<Settings|/settings>> or email [PRIVACY EMAIL].",
  },
  {
    topic: "Ticket fees",
    text: "We may raise our ticket fees at any time, with or without notice. The fee is always shown before you pay. See section 13.",
  },
];

const sections: Section[] = [
  {
    n: "2",
    id: "who-we-are",
    title: "Who we are",
    blocks: [
      {
        k: "c",
        items: [
          [
            "2.1",
            "Slotty Africa Limited (RC : 10067098 ) is the data controller for the personal data described in this policy. Our address is 58, obayan street, lagos.",
          ],
          [
            "2.2",
            "You can write to support@slotty.africa, call 09128288960, or use our <<contact page|/contact>>.",
          ],
          [
            "2.3",
            "This policy follows the Nigeria Data Protection Act 2023 (NDPA) and the rules and directives made under it.",
          ],
          [
            "2.4",
            "Event Hosts are separate controllers of the attendee data they receive for their own events. See section 7.",
          ],
        ],
      },
    ],
  },
  {
    n: "3",
    id: "data-we-collect",
    title: "What personal data we collect",
    blocks: [
      {
        k: "table",
        head: ["Type", "Examples", "When we collect it"],
        rows: [
          [
            "Account data",
            "Full name, email, phone number, passwords or one-time login codes, profile details",
            "When you sign up, log in or buy as a guest",
          ],
          [
            "Ticket and order data",
            "Events booked, ticket types, quantity, order number, QR ticket ID, check-in time",
            "When you buy, claim, download or use a ticket",
          ],
          [
            "Payment data",
            "Payment reference, amount, date, status, and card or bank details our payment partner shares with us in limited form",
            "When you pay. We do not receive your full card number.",
          ],
          [
            "Host verification data",
            "ID details, legal name, verified phone number, bank account name, number and bank, business details",
            "When you apply as a Host (our “Vibe Check”) and link a payout account",
          ],
          [
            "Public Host profile",
            "Organisation name, bio, website and social media links (Instagram, X, TikTok)",
            "When a Host adds them. They are shown on the Host’s public page.",
          ],
          [
            "Device and usage data",
            "IP address, browser, device type, pages viewed, approximate city, referral source",
            "When you use our website or app",
          ],
          [
            "Support and privacy requests",
            "What you tell us when you contact us, complain, or ask to access, correct or delete your data",
            "When you contact us or use the privacy tools in Settings",
          ],
          [
            "Consent records",
            "Which consents you gave or withdrew, and when",
            "When you tick or untick a consent box or cookie choice",
          ],
        ],
      },
      {
        k: "c",
        items: [
          [
            "3.1",
            "We do not knowingly ask for sensitive personal data, such as health, religion or political views. Please do not send it to us.",
          ],
          ["3.2", "If you give us data about another person, such as a guest, you confirm that you may do so."],
        ],
      },
    ],
  },
  {
    n: "4",
    id: "where-data-comes-from",
    title: "Where your data comes from",
    blocks: [
      {
        k: "c",
        items: [
          ["4.1", "Mostly from you."],
          ["4.2", "From our payment partner, which tells us whether a payment worked."],
          ["4.3", "From identity, phone and bank-account verification providers, for Hosts."],
          ["4.4", "From your device and cookies, as explained in section 8."],
          ["4.5", "From a Host, if the Host registers you for an event."],
        ],
      },
    ],
  },
  {
    n: "5",
    id: "why-we-use-your-data",
    title: "Why we use your data, and our legal basis",
    blocks: [
      { k: "p", t: "The NDPA says we need a lawful reason for each use. These are ours." },
      {
        k: "table",
        head: ["What we do", "Legal basis"],
        rows: [
          [
            "Create your account, sell you tickets, send your QR ticket, PDF pass and reminders",
            "Contract: we need this to do what you asked",
          ],
          ["Take payment, process refunds, pay Hosts", "Contract"],
          [
            "Check in tickets at the gate and stop the same ticket being used twice",
            "Contract and our legitimate interest in preventing fraud",
          ],
          [
            "Keep the platform secure, spot fraud and misuse, enforce our terms",
            "Legitimate interest",
          ],
          [
            "Verify Hosts and keep records for tax, anti-money-laundering and consumer-protection rules",
            "Legal obligation",
          ],
          ["Answer your questions, complaints and privacy requests", "Contract, legal obligation and legitimate interest"],
          ["Send you offers, presale alerts and newsletters", "Your consent"],
          ["Use analytics and similar cookies that are not strictly needed", "Your consent"],
          ["Count our users and improve the platform", "Legitimate interest"],
          ["Defend or bring legal claims", "Legitimate interest and legal obligation"],
        ],
      },
      {
        k: "c",
        items: [
          [
            "5.1",
            "Where we rely on legitimate interest, we first check that it does not unfairly override your rights.",
          ],
          [
            "5.2",
            "Where we rely on consent, you can withdraw it at any time. Withdrawing does not affect what we did before.",
          ],
          [
            "5.3",
            "We do not make decisions that significantly affect you using only automated tools. We use rules to catch fraud, such as blocking a ticket that has already been scanned. A person reviews any decision that could seriously affect you.",
          ],
        ],
      },
    ],
  },
  {
    n: "6",
    id: "how-we-count-users",
    title: "How we count our users",
    blocks: [
      {
        k: "c",
        items: [
          [
            "6.1",
            "We count the number of people who have registered on Slotty. Each person is counted once, however often they log in or buy.",
          ],
          [
            "6.2",
            "Our staff can see registered-user details in an admin area so they can run the service. Access is limited by role. Admin accounts use two-factor login. Every time a person opens a user’s details, we record it in an audit log.",
          ],
          ["6.3", "We also keep visitor totals, such as how many people viewed a page. These totals do not identify you."],
          ["6.4", "We use cookies to track visitors in more detail only if you accept them."],
        ],
      },
    ],
  },
  {
    n: "7",
    id: "who-we-share-with",
    title: "Who we share your data with",
    blocks: [
      {
        k: "table",
        head: ["Who", "What they get", "Why"],
        rows: [
          [
            "The Host of your event",
            "Your name, email, phone number and ticket details for that event",
            "So they can run the event, check you in and contact you about it",
          ],
          [
            "Our payment partner (Paystack)",
            "Payment details, and for Hosts the bank account details needed to set up payouts",
            "To process payments, refunds and Host payouts",
          ],
          [
            "Verification providers",
            "Host ID, phone and bank details",
            "To check who Hosts are",
          ],
          [
            "Hosting, email, SMS and WhatsApp providers",
            "The data needed to deliver those services",
            "To run the platform and message you",
          ],
          [
            "Analytics providers",
            "Cookie and usage data, only if you agree",
            "To understand how Slotty is used",
          ],
          [
            "Professional advisers and insurers",
            "Data needed for their advice",
            "Legal, tax and audit work",
          ],
          [
            "Courts, regulators and law enforcement",
            "What the law requires",
            "To obey the law",
          ],
          [
            "A buyer or partner of our business",
            "Data needed for the deal, under confidentiality",
            "If Slotty is sold or merged. Your rights stay the same.",
          ],
        ],
      },
      {
        k: "c",
        items: [
          ["7.1", "We do not sell your personal data."],
          [
            "7.2",
            "Hosts are responsible for how they use attendee data. They must use it only for their event and follow the NDPA.",
          ],
          ["7.3", "Our service providers may use your data only on our instructions and must protect it."],
        ],
      },
    ],
  },
  {
    n: "8",
    id: "cookies",
    title: "Cookies and similar technologies",
    blocks: [
      {
        k: "c",
        items: [
          [
            "8.1",
            "**Essential cookies** keep you logged in, protect against fraud and remember your cart. We use them without asking, because Slotty cannot work without them.",
          ],
          [
            "8.2",
            "**Analytics and other optional cookies** are used only if you click Accept on our cookie banner. The Reject button is just as easy to find.",
          ],
          ["8.3", "We do not load optional cookies before you choose."],
          [
            "8.4",
            "You can change your choice at any time through “Cookie settings” in the footer, or in your browser.",
          ],
          ["8.5", "Our Cookie Policy lists each cookie, what it does and how long it lasts."],
        ],
      },
    ],
  },
  {
    n: "9",
    id: "transfers-abroad",
    title: "Sending your data outside Nigeria",
    blocks: [
      {
        k: "c",
        items: [
          [
            "9.1",
            "Some of our providers, such as cloud hosting and email services, may store or process data outside Nigeria.",
          ],
          [
            "9.2",
            "We transfer personal data abroad only where the NDPA allows it. That means the country or the provider gives your data a level of protection that is adequate, or we use binding contract terms or another safeguard the law accepts.",
          ],
        ],
      },
    ],
  },
  {
    n: "10",
    id: "how-long-we-keep-data",
    title: "How long we keep your data",
    blocks: [
      {
        k: "table",
        head: ["Data", "How long"],
        rows: [
          ["Account data", "While your account is open, and for 12 months after you close it"],
          [
            "Order and payment records",
            "At least five years, as required for tax and consumer-protection records",
          ],
          [
            "Host verification records",
            "For as long as the law requires after the Host relationship ends, and at least five years",
          ],
          ["Consent records", "For as long as we rely on the consent, plus a short record that you withdrew it"],
          ["Support messages and privacy requests", "3 years after the matter closes"],
          ["Security and audit logs", "12 to 24 months, or longer if needed for an investigation"],
          ["Analytics data", "14 months"],
        ],
      },
      {
        k: "c",
        items: [
          ["10.1", "When we no longer need data, we delete it or make it anonymous."],
          ["10.2", "If a legal claim or investigation is under way, we may keep data longer."],
        ],
      },
    ],
  },
  {
    n: "11",
    id: "security",
    title: "How we protect your data",
    blocks: [
      {
        k: "c",
        items: [
          ["11.1", "We encrypt data in transit and at rest."],
          ["11.2", "We never store full card numbers. Our payment partner does that."],
          [
            "11.3",
            "Staff see only the data they need for their job. Admin accounts use two-factor login. Admin actions are logged.",
          ],
          [
            "11.4",
            "If a personal data breach is likely to put your rights at risk, we will tell the NDPC within 72 hours of becoming aware of it. If the risk to you is high, we will also tell you without undue delay, explain what happened and say what you can do.",
          ],
          ["11.5", "No system is perfectly secure. Please keep your login details and codes private."],
        ],
      },
    ],
  },
  {
    n: "12",
    id: "your-rights",
    title: "Your rights",
    blocks: [
      { k: "p", t: "Under the NDPA you have these rights." },
      {
        k: "table",
        head: ["Right", "What it means"],
        rows: [
          ["To be informed", "To know how we use your data. This policy explains it."],
          ["Access", "To get a copy of your data and details of how we use it"],
          ["Correction", "To have wrong or incomplete data fixed"],
          ["Deletion", "To ask us to delete data we no longer need or should not have"],
          ["Restriction", "To ask us to pause using your data while an issue is checked"],
          [
            "Objection",
            "To object to uses based on legitimate interest, and to stop direct marketing at any time",
          ],
          [
            "Portability",
            "To receive your data in a common format, or ask us to send it to another provider, where the law allows",
          ],
          ["Withdraw consent", "To take back a consent you gave"],
          ["Automated decisions", "To ask for a person to review a decision made only by automated means"],
        ],
      },
      {
        k: "c",
        items: [
          [
            "12.1",
            "To use a right, open the privacy tools in your <<Settings|/settings>> (you can download your data and send a request to our Data Protection Officer), or email us at  support@slotty.africa.",
          ],
          ["12.2", "We may need to confirm who you are first."],
          [
            "12.3",
            "We reply within 30 days. If your request is complex we may need longer, and we will tell you why.",
          ],
          [
            "12.4",
            "We do not charge for requests unless they are clearly unfounded or excessive.",
          ],
          [
            "12.5",
            "Some rights have limits. For example, we cannot delete records the law requires us to keep.",
          ],
          [
            "12.6",
            "If you are unhappy with our answer, you can complain to the Nigeria Data Protection Commission at ndpc.gov.ng. We would like the chance to fix the problem first.",
          ],
        ],
      },
    ],
  },
  {
    n: "13",
    id: "fees-and-changes",
    title: "Our ticketing fees and changes to this policy",
    blocks: [
      {
        k: "callout",
        n: "13.1 Ticketing fees",
        t: "Slotty reserves the right to increase, reduce or restructure its ticketing fees at any time, with or without notice. Our current fees are shown at checkout. Our <<Terms of Service|/terms>> explain how fee changes work.",
      },
      {
        k: "c",
        items: [
          [
            "13.2",
            "A fee change applies only to purchases made after the change takes effect. It never changes the price of a ticket you have already bought. The total you will pay, including every fee, is always shown to you before you pay. You agree to it when you click the pay button.",
          ],
          [
            "13.3",
            "**Changes to this policy.** We may update this policy. We will change the “Updated” date and post the new version on this page.",
          ],
          [
            "13.4",
            "If a change is important, for example we start using your data for a new purpose, we will tell you by email or in the app before it takes effect. Where the law requires your consent, we will ask for it again. We will not use your data in a new way that needs your consent unless you agree.",
          ],
        ],
      },
    ],
  },
  {
    n: "14",
    id: "children",
    title: "Children",
    blocks: [
      {
        k: "c",
        items: [
          ["14.1", "Slotty is for people aged 18 and over. We do not knowingly collect data from children."],
          [
            "14.2",
            "Some events may allow children to attend. A parent or guardian must buy the ticket and give consent for any child’s data, as the NDPA requires.",
          ],
          [
            "14.3",
            "If we learn that we hold a child’s data without proper consent, we will delete it.",
          ],
        ],
      },
    ],
  },
  {
    n: "15",
    id: "marketing",
    title: "Marketing messages",
    blocks: [
      {
        k: "c",
        items: [
          ["15.1", "We send offers and presale alerts only if you opt in. The box is never pre-ticked."],
          [
            "15.2",
            "Every marketing message has a simple unsubscribe link. You can also change your choice in your account.",
          ],
          [
            "15.3",
            "You will still get messages we must send, such as your ticket, event changes and refund updates.",
          ],
        ],
      },
    ],
  },
  {
    n: "16",
    id: "contact",
    title: "Contact and complaints",
    blocks: [
      {
        k: "table",
        head: ["Contact", "Details"],
        rows: [
          ["Privacy questions and requests", "support@slotty.africa, or the privacy tools in <<Settings|/settings>>"],
          ["General support and complaints", "support@slotty.africa, 09128288960, or our <<contact page|/contact>>"],
          ["Post", "Slotty Africa Limited, 58, obayan street, lagos"],
          ["Data protection regulator", "Nigeria Data Protection Commission, ndpc.gov.ng"],
          ["Consumer protection regulator", "Federal Competition and Consumer Protection Commission, fccpc.gov.ng"],
        ],
      },
      {
        k: "c",
        items: [["16.1", "We acknowledge complaints within 48 hours and aim to resolve them within 15 business days."]],
      },
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      intro="How Slotty collects, uses and protects your personal data, and the choices and rights you have under Nigerian law."
      effective={EFFECTIVE}
      updated={UPDATED}
      keyPointsTitle="1. The short version"
      keyPoints={keyPoints}
      sections={sections}
      other={[
        { href: "/terms", label: "Terms of Service" },
        { href: "/refund-policy", label: "Refund Policy" },
        { href: "/contact", label: "Contact us" },
      ]}
      draftNotice
    />
  );
}
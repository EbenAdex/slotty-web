import type { Metadata } from "next";
import { LegalLayout, type Section } from "@/components/legal/LegalLayout";

export const metadata: Metadata = {
  title: "Terms of Service | Slotty",
  description:
    "The terms for buying tickets and hosting events on Slotty, including fees, refunds, ticket limits and complaints.",
};

// Fill these in before launch.
const EFFECTIVE = "20 November 2026";
const UPDATED = "20 November 2026";

const keyPoints = [
  {
    topic: "Our role",
    text: "Slotty provides the platform. The Host runs the event and sells you the ticket.",
  },
  {
    topic: "Price",
   text: "Before you pay, you see the full total, including any applicable Processing Fee, Service Fee, and taxes. That is all you pay.",
  },
  {
    topic: "Our fees",
    text: "We may change our fees at any time, with or without notice. A change never affects a ticket you already bought.",
  },
  {
    topic: "Ticket limits",
    text: "Every event has a fixed number of tickets. We never sell more than that.",
  },
  {
    topic: "Refunds",
    text: "If an event is cancelled, you get back everything you paid. In other cases, the Host’s refund policy, shown before you buy, applies. See our <<Refund Policy|/refund-policy>>.",
  },
  { topic: "Entry", text: "Each QR code works once. Do not share it." },
  {
    topic: "Your rights",
    text: "Nothing in these terms takes away your rights under Nigerian consumer law.",
  },
  {
    topic: "Complaints",
    text: "We reply within 48 hours and aim to solve the problem within 15 business days. You can also go to the FCCPC or a court.",
  },
];

const sections: Section[] = [
  {
    n: "1",
    id: "who-we-are",
    title: "Who we are and what these terms cover",
    blocks: [
      {
        k: "c",
        items: [
          [
            "1.1",
            "Slotty is run by Slotty Africa Limited (RC : 10067098), a company registered in Nigeria. Our address is 58, obayan street, lagos. In these terms, “Slotty”, “we” and “us” mean Slotty Africa Limited.",
          ],
          ["1.2", "You can reach us at support@slotty.africa, 09128288960, or through our <<contact page|/contact>>."],
          [
            "1.3",
            "These terms apply when you visit or use our website and apps (the “Platform”) to find events, buy or claim tickets, host events or scan tickets.",
          ],
          [
            "1.4",
            "Our <<Privacy Policy|/privacy>>, <<Refund Policy|/refund-policy>>, <<Ticket Transfer Rules|/transfer-rules>> and Cookie Policy are part of these terms.",
          ],
          [
            "1.5",
            "In these terms, a “Host” is a person or business that lists an event. An “Attendee” is a person who buys or claims a ticket. A “Ticket” is a right to enter an event. An “Event” is anything a Host lists on Slotty.",
          ],
        ],
      },
    ],
  },
  {
    n: "2",
    id: "agreeing",
    title: "Agreeing to these terms",
    blocks: [
      {
        k: "c",
        items: [
          [
            "2.1",
            "You must be at least 18 and able to enter a binding contract to use Slotty. A parent or guardian must buy tickets for a child.",
          ],
          [
            "2.2",
            "You agree to these terms by a clear action: ticking an unticked box or clicking a button such as “Create account” or “Pay”. We show you the terms before you do this.",
          ],
          [
            "2.3",
            "Before you pay, we also show a short notice of the most important terms: the total price, our fee, the refund policy and any limits on your rights. You agree to those separately.",
          ],
          ["2.4", "If you use Slotty for a business or organisation, you confirm that you can bind it to these terms."],
        ],
      },
    ],
  },
  {
    n: "3",
    id: "account",
    title: "Your account",
    blocks: [
      {
        k: "c",
        items: [
          ["3.1", "You log in with the details or one-time codes we give you, sent to your email or phone."],
          ["3.2", "Give us true and current information. One person should have one account."],
          [
            "3.3",
            "If you buy as a guest, we create an account linked to your email or phone, so your tickets are in one place.",
          ],
          [
            "3.4",
            "Keep your login details and codes private. Tell us at once if someone else may be using your account. You are responsible for what happens on your account, unless we caused it.",
          ],
        ],
      },
    ],
  },
  {
    n: "4",
    id: "how-slotty-works",
    title: "How Slotty works",
    blocks: [
      {
        k: "c",
        items: [
          ["4.1", "Slotty is a platform. It connects Hosts with Attendees."],
          [
            "4.2",
            "When you buy a ticket, your contract to attend the event is with the Host. We collect payment for the Host and issue your ticket. We are not the organiser of an event unless the event page says so.",
          ],
          ["4.3", "Every event page shows the Host’s name and contact details."],
          [
            "4.4",
            "We check Hosts through our “Vibe Check” process. A Vibe Check does not guarantee that an event will be safe, on time or as described.",
          ],
          [
            "4.5",
            "If a Host cancels, disappears or an event is not as described, we will help you get a refund. See sections 10 and 18.",
          ],
          ["4.6", "Slotty is not a bank. Payments are processed by our licensed payment partner."],
        ],
      },
    ],
  },
  {
    n: "5",
    id: "buying",
    title: "Buying and claiming tickets",
    blocks: [
      {
        k: "c",
        items: [
          [
            "5.1",
           "**Price.** Before you pay, we show the total in naira. It lists the ticket price, any Processing or Service Fee, and any taxes, and then the total. You pay only that total.",
          ],
          [
            "5.2",
            "**Holding your tickets.** We hold your tickets for [10] minutes while you check out. If you do not pay in time, they go back on sale.",
          ],
          [
            "5.3",
            "**Fixed ticket limits.** Each ticket type has a fixed capacity set by the Host. When it is reached, sales stop and we do not sell more. Only we can raise a limit, and only after the Host asks us in writing and we approve it.",
          ],
          ["5.4", "**Order limits.** You can buy up to [6] tickets of each type per order."],
          [
            "5.5",
            "**Payment.** You pay by card or bank transfer through our payment partner. You agree to its terms when you pay. We do not store your card number.",
          ],
          [
            "5.6",
            "**Your record.** After payment, we send you your ticket with a QR code, which you can also download as a PDF or calendar file. We also send a record of the transaction. It shows the Host, the event, the price, our fee, taxes, the date and the total. We keep these records for at least five years.",
          ],
          ["5.7", "**Free events.** Free tickets cost ₦0 and carry no Slotty fee."],
          [
            "5.8",
            "**Payment problems.** If you are charged but get no ticket, tell us. We will fix it or refund you within 7 business days.",
          ],
          [
            "5.9",
            "**Price errors.** If a price is wrong, we will tell you before you pay. We will not charge you more than the total you saw and agreed to.",
          ],
        ],
      },
    ],
  },
  {
    n: "6",
    id: "using-your-ticket",
    title: "Using your ticket",
    blocks: [
      {
        k: "c",
        items: [
          [
            "6.1",
            "Each QR code works once. After it is scanned, it cannot be used again. Do not post or share it.",
          ],
          [
            "6.2",
            "Follow the Host’s entry rules, the venue rules and lawful instructions from security. A Host may refuse entry if you break the rules.",
          ],
          [
            "6.3",
            "If a Host allows it, you can pass a ticket to a friend using the transfer feature. See our <<Ticket Transfer Rules|/transfer-rules>>.",
          ],
          [
            "6.4",
            "You must not resell tickets for profit, in bulk or on other websites. If you do, we may cancel those tickets and refund the original buyer.",
          ],
          ["6.5", "If you lose your ticket, log in and open <<My Tickets|/tickets>>."],
          ["6.6", "Some events have age limits or ask for ID. The event page will say so."],
        ],
      },
    ],
  },
  {
    n: "7",
    id: "fees",
    title: "Our fees",
    blocks: [
      {
        k: "c",
        items: [
          ["7.1", "**Free tickets** carry no Slotty fee."],
          [
            "7.2",
            "**Processing Fee (Buyer).** On paid tickets, the buyer pays Paystack’s payment processing fee on top of the ticket price, shown as “Processing Fee” at checkout. For local card payments, this is currently grossed up at 1.5% + ₦100 (the ₦100 flat fee is waived on orders under ₦2,500), capped at ₦2,000.",
          ],
          [
            "7.3",
            "**Host Commission.** At the date of these terms, Slotty charges Hosts a 5% commission on paid ticket sales. It is deducted from the ticket price before payout, so Hosts receive 95% of the ticket price they set.",
          ],
        ],
      },
      {
        k: "table",
        head: ["Example at today’s fee", "Amount"],
        rows: [
          ["Ticket price (set by the Host)", "₦5,000.00"],
          ["Processing Fee (buyer pays Paystack, grossed up)", "₦177.66"],
          ["Total the buyer pays", "₦5,177.66"],
          ["Slotty Host Commission (5% of ₦5,000)", "₦250.00"],
          ["Amount the Host receives (95%)", "₦4,750.00"],
        ],
      },
      {
        k: "c",
        items: [
          [
            "7.4",
            "We do not add any other charge at checkout. If we ever add one, we show it separately before you pay.",
          ],
        ],
      },
      {
        k: "callout",
        n: "7.5 Our right to change fees",
        t: "Slotty may increase, reduce or restructure its fees at any time, with or without notice to users. This includes changing the Host Commission, introducing or adjusting a buyer Service Fee, or changing how payment processing fees are allocated.",
      },
      { k: "c", items: [["7.6", "**How fee changes work.**"]] },
      {
        k: "ul",
        items: [
          "A fee change applies only to purchases made after the change takes effect.",
          "It never changes the price of a ticket you have already bought or an order you have already paid for.",
          "Before you pay, you always see the total with every fee included. We never charge a fee that was not shown to you at checkout.",
          "If the total changes while you are checking out, we show you the new total, and you must agree to it before you pay.",
        ],
      },
      {
        k: "c",
        items: [
          [
            "7.7",
            "**Fees for Hosts.** A fee change can also apply to tickets sold after the change for an event that is already published. If we introduce or raise a charge on Hosts, we show it in your dashboard before it is taken from a payout. If you do not accept the change, you can stop selling tickets for that event, or cancel it and refund buyers under section 10.",
          ],
          [
            "7.8",
            "**Taxes.** VAT or other taxes may apply to our fees. We show them separately at checkout. Hosts are responsible for the taxes on their own ticket income.",
          ],
        ],
      },
    ],
  },
  {
    n: "8",
    id: "hosts",
    title: "Rules for Hosts",
    blocks: [
      {
        k: "c",
        items: [
          [
            "8.1",
            "**Verification.** To host, you must complete our Vibe Check. You must give true ID and business details, verify your phone number, and link a bank account whose name matches your verified legal name. We may refuse or remove any Host.",
          ],
          [
            "8.2",
            "**Accurate listings.** Your listing must be accurate and complete. It must state the name, date, time, venue, prices, ticket limits, age rules and refund policy. You must own or have permission to use your images and text.",
          ],
          [
            "8.3",
            "**Ticket limits.** You set each ticket limit before sales start. You cannot lower it below the number already sold. To raise it, send a capacity request through your dashboard. We may approve it, approve a different number or refuse it. We record every change in our audit log.",
          ],
          [
            "8.4",
            "**Permits and the law.** You must get every permit, licence and approval your event needs and pay all taxes and levies. This can include venue, police, fire, safety, local government and signage approvals. You must run the event safely and follow the law. We do not check every permit for you.",
          ],
          [
            "8.5",
            "**Honouring tickets.** You must let valid ticket holders in and run the event as listed. Tell us at once if you cancel or change the event.",
          ],
          [
            "8.6",
            "**Attendee data.** You receive attendee data only for your own event. Use it only for that event and follow the Nigeria Data Protection Act 2023.",
          ],
          ["8.7", "**Your team.** You are responsible for your gate staff and anyone else you appoint."],
          [
            "8.8",
            "**Payouts.** We pay you through our licensed payment partner into your verified bank account. The timing is shown in your dashboard. We may delay, hold or reverse a payout where we have a good reason, such as refunds owed, chargebacks, suspected fraud, a court or regulator order, or an unresolved complaint. We will tell you why where we lawfully can.",
          ],
          [
            "8.9",
            "**Public profile.** Information you add to your Host profile, such as your organisation name, bio and social links, is shown publicly.",
          ],
        ],
      },
    ],
  },
  {
    n: "9",
    id: "conduct",
    title: "Rules for everyone",
    blocks: [
      { k: "p", t: "You must not:" },
      {
        k: "ul",
        items: [
          "break any law or help anyone else to;",
          "list a fake event or sell tickets you cannot honour;",
          "use false identity or payment details;",
          "use bots, scripts or tricks to get tickets, avoid ticket limits or copy or alter a QR code;",
          "harass, threaten or discriminate against anyone;",
          "upload anything unlawful, defamatory or that infringes someone else’s rights;",
          "use Slotty to launder money or finance crime;",
          "scrape our site, attack our systems or look for ways around our security; or",
          "stop others from using Slotty.",
        ],
      },
    ],
  },
  {
    n: "10",
    id: "refunds",
    title: "Refunds, cancellations and changes",
    blocks: [
      {
        k: "c",
        items: [
          [
            "10.1",
            "**Host’s refund policy.** Every event page shows the Host’s refund policy before you buy. It applies to your purchase, but it cannot take away your legal rights. See also our <<Refund Policy|/refund-policy>>.",
          ],
          [
            "10.2",
           "**Event cancelled.** If an event is cancelled, you get back everything you paid for that ticket, including any Processing or Service Fee. We refund you within 7 business days of the cancellation being confirmed, to the way you paid. We start the refund for you where we can.",
          ],
          [
            "10.3",
            "**Event changed.** If a Host postpones an event or makes a major change, such as a new date, a new venue or a different main act, you can ask for a refund within [14] days of the announcement if you cannot attend.",
          ],
          [
            "10.4",
            "**Not as described.** If an event is not as described or you are refused entry without good reason, contact us. We will look into it with the Host and refund you where you are entitled to one.",
          ],
          [
            "10.5",
            "**How we refund.** We refund to your original payment method. We will not make you take vouchers or credit instead of a refund you are entitled to.",
          ],
          [
            "10.6",
            "**Chargebacks.** Please contact us before you ask your bank for a chargeback. We may pause your account while one is open.",
          ],
          [
            "10.7",
            "**Recovering from Hosts.** If we refund you because of a Host’s act or failure, we may take that amount from the Host’s payouts.",
          ],
        ],
      },
    ],
  },
  {
    n: "11",
    id: "content-and-ip",
    title: "Content and intellectual property",
    blocks: [
      {
        k: "c",
        items: [
          [
            "11.1",
            "Slotty, its logo, design and software belong to us or our licensors. You may use the Platform only as these terms allow.",
          ],
          [
            "11.2",
            "Hosts keep ownership of their content. Hosts give us a non-exclusive licence to show and promote their events on Slotty and in our marketing, for as long as the event is listed.",
          ],
          [
            "11.3",
            "If you think content on Slotty infringes your rights, email us at support@slotty.africa with the details. We will review it and act where appropriate.",
          ],
        ],
      },
    ],
  },
  {
    n: "12",
    id: "messages",
    title: "Messages and marketing",
    blocks: [
      {
        k: "c",
        items: [
          [
            "12.1",
            "We send messages we need to send, such as your ticket, reminders, event changes and refund updates.",
          ],
          ["12.2", "We send offers and presale alerts only if you opt in. You can opt out at any time."],
        ],
      },
    ],
  },
  {
    n: "13",
    id: "privacy",
    title: "Privacy",
    blocks: [{ k: "p", t: "Our <<Privacy Policy|/privacy>> explains how we use your personal data." }],
  },
  {
    n: "14",
    id: "suspending",
    title: "Suspending or closing accounts",
    blocks: [
      {
        k: "c",
        items: [
          ["14.1", "You can close your account at any time. Tickets you already bought stay valid."],
          [
            "14.2",
            "We may suspend or close an account, or remove an event, if you break these terms, we suspect fraud, the law requires it, or there is a risk to safety or security.",
          ],
          [
            "14.3",
            "Where it is lawful and practical, we will tell you why and let you reply before we act. In urgent cases we may act first and explain afterwards.",
          ],
          [
            "14.4",
            "To challenge a decision, email us at support@slotty.africa. We will review it within 15 business days.",
          ],
        ],
      },
    ],
  },
  {
    n: "15",
    id: "platform-changes",
    title: "Changes to the Platform",
    blocks: [
      {
        k: "c",
        items: [
          [
            "15.1",
            "We may update, improve or remove features. We aim to keep Slotty running but cannot promise it will always be available or error-free.",
          ],
          ["15.2", "We may carry out maintenance. We will try to give notice and to do it at quiet times."],
        ],
      },
    ],
  },
  {
    n: "16",
    id: "responsibility",
    title: "Our responsibility to you",
    blocks: [
      {
        k: "c",
        items: [
          ["16.1", "We will provide the Platform with reasonable care and skill."],
          [
            "16.2",
            "Nothing in these terms limits or excludes our liability for death or personal injury caused by our negligence, for fraud, or for anything the law does not allow us to limit. Nothing takes away your rights under the Federal Competition and Consumer Protection Act 2018.",
          ],
          [
            "16.3",
            "We are not responsible for how a Host runs an event, including its safety, quality, venue or cancellation. Where the law makes us answerable, or where we hold your money for an event, we will help you as set out in sections 4.5 and 10.",
          ],
          [
            "16.4",
            "As far as the law allows, we are not liable for indirect losses, such as lost profit or lost opportunity. For other losses, our total liability for a claim linked to one transaction is limited to the amount you paid for that transaction. For Hosts, it is limited to the fees you paid us in the 12 months before the claim.",
          ],
          [
            "16.5",
            "We are not liable for a delay or failure caused by something outside our reasonable control, such as a power cut, a network or payment-partner outage or a government order. Where you paid and did not get a ticket, we will still fix it or refund you.",
          ],
        ],
      },
    ],
  },
  {
    n: "17",
    id: "host-indemnity",
    title: "Hosts’ promise to cover claims",
    blocks: [
      {
        k: "p",
        t: "A Host must cover Slotty for losses, claims and costs from third parties that arise from the Host’s event, content or breach of these terms or the law. This does not apply to the extent that we caused the loss ourselves.",
      },
    ],
  },
  {
    n: "18",
    id: "complaints",
    title: "Complaints and disputes",
    blocks: [
      {
        k: "c",
        items: [
          [
            "18.1",
            "**Complaints.** Email us at support@slotty.africa, call 09128288960 or use our <<contact page|/contact>>.",
          ],
          [
            "18.2",
            "We acknowledge a complaint within 48 hours. We aim to give you an answer or a fix within 15 business days. If we need longer, we will tell you why before the 15 days end and give a new date, no more than 15 business days later.",
          ],
          [
            "18.3",
            "**Going further.** If we do not solve the problem, you can complain to the Federal Competition and Consumer Protection Commission (fccpc.gov.ng) or go to a court. Nothing in these terms stops you from doing that.",
          ],
          ["18.4", "**Law.** These terms are governed by the laws of the Federal Republic of Nigeria."],
          [
            "18.5",
            "**Courts.** Disputes go to the courts of Nigeria that have jurisdiction. For disputes with Hosts, we will first try to settle it by talking and then by mediation for 30 days. If that fails, either of us can go to the courts of Lagos State.",
          ],
        ],
      },
    ],
  },
  {
    n: "19",
    id: "changes",
    title: "Changes to these terms",
    blocks: [
      {
        k: "c",
        items: [
          [
            "19.1",
            "We may update these terms. We will change the “Updated” date and post the new version.",
          ],
          [
            "19.2",
            "If a change affects your money, rights or duties, we will tell you at least [14] days before it applies, by email or in the app. We will ask you to agree again by clicking to accept before you continue. Silence or carrying on using Slotty does not count as agreement to a change like that.",
          ],
          ["19.3", "We may make urgent changes at once where the law or security requires it."],
          [
            "19.4",
            "Changes to terms never affect tickets you have already bought or orders you have already paid for. Fee changes work as set out in section 7.",
          ],
        ],
      },
    ],
  },
  {
    n: "20",
    id: "general",
    title: "General",
    blocks: [
      {
        k: "c",
        items: [
          [
            "20.1",
            "**Whole agreement.** These terms and the policies they mention are the whole agreement between you and us about Slotty.",
          ],
          [
            "20.2",
            "**If a part is invalid.** If a court finds part of these terms unenforceable, the rest still applies.",
          ],
          ["20.3", "**No waiver.** If we do not enforce a right straight away, we can still enforce it later."],
          [
            "20.4",
            "**Transfer.** We may transfer our rights and duties to a successor, as long as your rights are not made worse. You may not transfer yours without our written consent, except for passing a ticket on as section 6.3 allows.",
          ],
          [
            "20.5",
            "**Electronic records.** You agree that electronic records, messages and signatures are valid for these terms.",
          ],
          [
            "20.6",
            "**Notices.** We may give notice by email, in the app or on the Platform. You can give notice to support@slotty.africa.",
          ],
          ["20.7", "**Language.** These terms are in English."],
        ],
      },
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Service"
      intro="The rules for buying tickets and hosting events on Slotty, written in plain words. Please read them before you pay."
      effective={EFFECTIVE}
      updated={UPDATED}
      keyPointsTitle="Key points in plain words"
      keyPoints={keyPoints}
      sections={sections}
      other={[
        { href: "/privacy", label: "Privacy Policy" },
        { href: "/refund-policy", label: "Refund Policy" },
        { href: "/transfer-rules", label: "Ticket Transfer Rules" },
      ]}
      draftNotice
    />
  );
}
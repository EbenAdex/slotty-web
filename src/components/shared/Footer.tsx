"use client";

import { useState } from "react";
import Link from "next/link";
import { JetBrains_Mono } from "next/font/google";
import { Send, ShieldCheck, MessageCircle, CheckCircle2, Ticket } from "lucide-react";

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
});

function InstagramIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function TwitterIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
    </svg>
  );
}

/**
 * Ticket shape: stamp-style perforated edge, big circular notches at the
 * four corners and at the top/bottom of the stub divider. Drawn with a CSS
 * mask so the background photo shows through the cut-outs.
 *
 * Put your crowd photo at: public/images/footer-crowd.jpg
 */
const css = `
.slotty-ticket{
  --notch:20px;
  --stub:30%;
  --stubH:140px;
  --div:
    radial-gradient(circle var(--notch) at var(--stub) 0, transparent calc(var(--notch) - 1px), #000 var(--notch)),
    radial-gradient(circle var(--notch) at var(--stub) 100%, transparent calc(var(--notch) - 1px), #000 var(--notch));
  --mk:
    radial-gradient(circle at 50% 0, transparent 3px, #000 3.5px),
    radial-gradient(circle at 50% 100%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 0 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 100% 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle 20px at 0 0, transparent 19px, #000 20px),
    radial-gradient(circle 20px at 100% 0, transparent 19px, #000 20px),
    radial-gradient(circle 20px at 0 100%, transparent 19px, #000 20px),
    radial-gradient(circle 20px at 100% 100%, transparent 19px, #000 20px),
    var(--div);
  -webkit-mask-image: var(--mk);
  mask-image: var(--mk);
  -webkit-mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%;
  mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%;
  -webkit-mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  -webkit-mask-position: 0 0;
  mask-position: 0 0;
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}
@media (max-width:767px){
  .slotty-ticket{
    --div:
      radial-gradient(circle var(--notch) at 0 var(--stubH), transparent calc(var(--notch) - 1px), #000 var(--notch)),
      radial-gradient(circle var(--notch) at 100% var(--stubH), transparent calc(var(--notch) - 1px), #000 var(--notch));
  }
}
.slotty-grain{position:relative;isolation:isolate}
.slotty-grain::before{
  content:"";position:absolute;inset:0;pointer-events:none;opacity:.35;mix-blend-mode:multiply;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
}
.slotty-photo{
  background:
    radial-gradient(60% 50% at 25% 10%, rgba(255,255,255,.18), transparent 70%),
    radial-gradient(40% 40% at 80% 5%, rgba(255,255,255,.12), transparent 70%),
    url("https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&q=80") center / cover no-repeat,
    #0b0b0b;
  filter:grayscale(1) contrast(1.15) brightness(.6);
}
`;

const socials = [
  { label: "Instagram", href: "https://instagram.com", icon: <InstagramIcon className="h-3.5 w-3.5" /> },
  { label: "X", href: "https://x.com", icon: <TwitterIcon className="h-3.5 w-3.5" /> },
  { label: "WhatsApp", href: "https://whatsapp.com", icon: <MessageCircle className="h-3.5 w-3.5" /> },
];

export function Footer() {
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (newsletterEmail.trim()) {
      setSubscribed(true);
      setNewsletterEmail("");
    }
  };

  const label = "mb-2 text-[11px] text-black/60";
  const linkClass = `${mono.className} text-[13px] font-medium text-black hover:underline underline-offset-4`;

  return (
    <footer className="relative isolate overflow-hidden bg-[#070707] text-white selection:bg-[#9ee04a] selection:text-black">
      <style dangerouslySetInnerHTML={{ __html: css }} />

      {/* Background photo + fade */}
      <div className="slotty-photo absolute inset-0 -z-20" aria-hidden="true" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/50 via-black/20 to-black" aria-hidden="true" />

      <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6">
        {/* Top bar: brand tag + social tabs */}
        <div className="flex items-start justify-between gap-4">
          <Link
            href="/"
            className={`${mono.className} border border-white/20 bg-black/60 px-3 py-1.5 text-[11px] uppercase tracking-widest text-white hover:border-[#9ee04a]`}
          >
            Slotty
          </Link>
          <div className="flex border border-white/10 bg-black/60">
            {socials.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                aria-label={s.label}
                className={`${mono.className} flex items-center gap-1.5 bg-black px-3 py-2 text-[11px] uppercase tracking-wider text-white transition-colors hover:bg-[#9ee04a] hover:text-black`}
              >
                {s.icon}
                <span className="hidden sm:inline">{s.label}</span>
              </a>
            ))}
          </div>
        </div>

        {/* Ticket */}
        <div className="slotty-ticket mt-16 grid sm:mt-24 md:grid-cols-[30%_1fr]">
          {/* Stub */}
          <div
            className="slotty-grain flex h-[140px] flex-row items-center justify-center gap-5 bg-[#9ee04a] px-4 text-[#0b0b0b] md:h-auto md:flex-col md:justify-between md:px-6 md:py-9"
          >
            <p className={`${mono.className} text-3xl font-extrabold uppercase tracking-[0.12em] md:text-4xl`}>
              Slotty
            </p>
            <Ticket className="h-12 w-12 md:h-24 md:w-24" strokeWidth={1.75} aria-hidden="true" />
            <p className="hidden text-center text-sm font-extrabold uppercase leading-tight tracking-wide md:block">
              Slotty Africa
              <br />
              Limited
            </p>
          </div>

          {/* Paper panel */}
          <div className="slotty-grain border-t border-dashed border-black/50 bg-[#cbc6c5] p-6 text-[#0b0b0b] sm:p-8 md:border-l md:border-t-0">
            {/* Headline row */}
            <div className="flex items-start justify-between gap-4 border-b border-dashed border-black/50 pb-4">
              <h3 className="max-w-xl text-xl font-extrabold leading-tight tracking-tight sm:text-3xl">
                Never miss hot rave drops &amp; exclusive event access.
              </h3>
              <span className={`${mono.className} hidden text-2xl font-extrabold sm:block sm:text-3xl`}>2026</span>
            </div>
            <p className="mt-3 max-w-xl text-xs text-black/70">
              Subscribe to get instant notifications when hosts launch secret presales and flash discounts.
            </p>

            {/* Link columns */}
            <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3">
              <div>
                <h4 className={label}>Platform</h4>
                <ul className="space-y-1.5">
                  <li><Link href="/" className={linkClass}>Explore All Events</Link></li>
                  <li><Link href="/host" className={linkClass}>Host Vibe Check</Link></li>
                  <li><Link href="/tickets" className={linkClass}>My Ticket Portal</Link></li>
                  <li><Link href="/scanner" className={linkClass}>Gate Scanner Portal</Link></li>
                </ul>
              </div>
              <div>
                <h4 className={label}>Organizers</h4>
                <ul className="space-y-1.5">
                  <li><Link href="/dashboard" className={linkClass}>Host Dashboard</Link></li>
                  <li><Link href="/dashboard/analytics" className={linkClass}>Sales &amp; Analytics</Link></li>
                  <li><Link href="/dashboard/settlements" className={linkClass}>NIBSS Payout Manager</Link></li>
                  <li><Link href="/admin" className={linkClass}>Super-Admin Oversight</Link></li>
                </ul>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <h4 className={label}>Legal &amp; Data Trust</h4>
                <ul className="space-y-1.5">
                  <li className={`${mono.className} text-[13px] font-bold`}>NDPA 2023 Compliant</li>
                  <li className={`${mono.className} cursor-pointer text-[13px] font-medium hover:underline underline-offset-4`}>Privacy Policy</li>
                  <li className={`${mono.className} cursor-pointer text-[13px] font-medium hover:underline underline-offset-4`}>Terms of Service</li>
                  <li className={`${mono.className} cursor-pointer text-[13px] font-medium hover:underline underline-offset-4`}>Ticket Transfer Rules</li>
                </ul>
              </div>
            </div>

            {/* Newsletter */}
            <form onSubmit={handleSubscribe} className="mt-7 space-y-2.5">
              {subscribed ? (
                <div
                  className={`${mono.className} flex w-full items-center justify-center gap-2 rounded-[4px] border border-black bg-[#9ee04a] py-3 text-xs font-bold uppercase tracking-wider`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>You&apos;re on the presale list!</span>
                </div>
              ) : (
                <>
                  <input
                    type="email"
                    placeholder="Enter your email address..."
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    className={`${mono.className} w-full rounded-[4px] border border-black/70 bg-black/5 px-4 py-3 text-xs text-black placeholder-black/50 focus:outline-none focus:ring-2 focus:ring-black/60`}
                    required
                  />
                  <button
                    type="submit"
                    className={`${mono.className} flex w-full items-center justify-center gap-2 rounded-[4px] border border-black bg-[#9ee04a] py-3 text-xs font-bold uppercase tracking-wider transition-colors hover:bg-[#b2ee62]`}
                  >
                    <span>Join the presale list</span>
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </form>
          </div>
        </div>

        {/* Bottom bar */}
        <div className={`${mono.className} mt-8 flex flex-col items-start justify-between gap-4 text-[11px] text-white/60 md:flex-row md:items-center`}>
          <p className="max-w-xl leading-relaxed">
            Slotty Africa Limited (RC CAC Registered). Self-service event discovery, hard capacity limits, digital
            ticket verification, and NDPA compliance engine.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
            <p>© 2026 Slotty Africa Limited. All rights reserved.</p>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[#9ee04a]" />
              <span>Secure 256-Bit SSL Encrypted Transactions</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
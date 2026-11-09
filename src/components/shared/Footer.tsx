"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, Send, ShieldCheck, MessageCircle, CheckCircle2 } from "lucide-react";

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

  return (
    <footer className="bg-slate-950 text-slate-100 border-t border-slate-800/80 pt-16 pb-12 px-4 selection:bg-lime-400 selection:text-slate-950">
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Top Newsletter & High-Impact Callout */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-10 backdrop-blur-xl flex flex-col lg:flex-row lg:items-center justify-between gap-8 shadow-2xl">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-lime-400/10 border border-lime-400/30 text-lime-400 text-xs font-mono uppercase font-bold tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Stay In The Loop</span>
            </div>
            <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Never miss hot rave drops & exclusive event access.
            </h3>
            <p className="text-xs sm:text-sm text-slate-400">
              Subscribe to get instant notifications when hosts launch secret presales and flash discounts.
            </p>
          </div>

          <form onSubmit={handleSubscribe} className="w-full lg:max-w-md flex flex-col sm:flex-row gap-2.5">
            {subscribed ? (
              <div className="w-full p-3.5 bg-lime-400/10 border border-lime-400/30 text-lime-400 rounded-2xl text-xs font-bold flex items-center justify-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                <span>You're on the presale list!</span>
              </div>
            ) : (
              <>
                <input
                  type="email"
                  placeholder="Enter your email address..."
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  className="flex-1 px-4 py-3 bg-slate-950 border border-slate-800 rounded-2xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-lime-400/50"
                  required
                />
                <button
                  type="submit"
                  className="bg-lime-400 hover:bg-lime-300 text-slate-950 font-black px-6 py-3 rounded-2xl text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-lime-400/10"
                >
                  <span>Subscribe</span>
                  <Send className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </form>
        </div>

        {/* Footer Navigation & Legal Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 text-xs border-b border-slate-800/80 pb-12">
          {/* Brand Info */}
          <div className="space-y-4 md:col-span-1">
            <Link href="/" className="inline-block text-2xl font-black tracking-tighter text-white">
              Slotty<span className="text-lime-400">.</span>
            </Link>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Slotty Africa Limited (RC CAC Registered). Self-service event discovery, hard capacity limits, digital ticket verification, and NDPA compliance engine.
            </p>
            <div className="flex items-center gap-3 text-slate-400">
              <a href="https://instagram.com" target="_blank" rel="noreferrer" className="p-2 bg-slate-900 rounded-xl hover:text-lime-400 hover:bg-slate-800 transition-colors">
                <InstagramIcon className="h-4 w-4" />
              </a>
              <a href="https://x.com" target="_blank" rel="noreferrer" className="p-2 bg-slate-900 rounded-xl hover:text-lime-400 hover:bg-slate-800 transition-colors">
                <TwitterIcon className="h-4 w-4" />
              </a>
              <a href="https://whatsapp.com" target="_blank" rel="noreferrer" className="p-2 bg-slate-900 rounded-xl hover:text-lime-400 hover:bg-slate-800 transition-colors">
                <MessageCircle className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Platform Links */}
          <div className="space-y-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-slate-300 font-bold">Platform</h4>
            <ul className="space-y-2 text-slate-400 text-[11px]">
              <li><Link href="/" className="hover:text-lime-400 transition-colors">Explore All Events</Link></li>
              <li><Link href="/host" className="hover:text-lime-400 transition-colors">Host Vibe Check</Link></li>
              <li><Link href="/tickets" className="hover:text-lime-400 transition-colors">My Ticket Portal</Link></li>
              <li><Link href="/scanner" className="hover:text-lime-400 transition-colors">Gate Scanner Portal</Link></li>
            </ul>
          </div>

          {/* Organizer Solutions */}
          <div className="space-y-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-slate-300 font-bold">Organizers</h4>
            <ul className="space-y-2 text-slate-400 text-[11px]">
              <li><Link href="/dashboard" className="hover:text-lime-400 transition-colors">Host Dashboard</Link></li>
              <li><Link href="/dashboard/analytics" className="hover:text-lime-400 transition-colors">Sales & Analytics</Link></li>
              <li><Link href="/dashboard/settlements" className="hover:text-lime-400 transition-colors">NIBSS Payout Manager</Link></li>
              <li><Link href="/admin" className="hover:text-lime-400 transition-colors">Super-Admin Oversight</Link></li>
            </ul>
          </div>

          {/* Legal & Compliance */}
          <div className="space-y-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-slate-300 font-bold">Legal & Data Trust</h4>
            <ul className="space-y-2 text-slate-400 text-[11px]">
              <li><span className="text-slate-300 font-semibold">NDPA 2023 Compliant</span></li>
              <li><span className="hover:text-slate-300 cursor-pointer">Privacy Policy</span></li>
              <li><span className="hover:text-slate-300 cursor-pointer">Terms of Service</span></li>
              <li><span className="hover:text-slate-300 cursor-pointer">Ticket Transfer Rules</span></li>
            </ul>
          </div>
        </div>

        {/* Copyright & Disclaimer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500 font-mono">
          <p>© 2026 Slotty Africa Limited. All rights reserved.</p>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-lime-400" />
            <span>Secure 256-Bit SSL Encrypted Transactions</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
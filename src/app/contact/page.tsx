"use client";

import { MapPin, ShieldCheck } from "lucide-react";
import { SupportChatBox } from "@/components/shared/SupportChatBox";

export default function ContactSupportPage() {
  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-4 space-y-5">
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Support &amp; Enquiries
          </p>
          <h1 className="text-3xl font-black tracking-tight">
            Chat with Slotty Support
          </h1>
          <p className="text-sm text-white/70 leading-relaxed">
            Every complaint and general enquiry goes directly to the Slotty Admin support
            desk—no email forwarding or middlemen.
          </p>
          <div className="space-y-3 pt-2 text-xs font-mono text-white/75">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#9ee04a]" />
              <span>Direct User ↔ Admin Support Inbox</span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 text-[#9ee04a]" />
              <span>Lagos, Federal Republic of Nigeria</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8">
          <SupportChatBox mode="page" />
        </div>
      </div>
    </div>
  );
}
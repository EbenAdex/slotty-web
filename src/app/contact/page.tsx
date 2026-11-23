"use client";

import { useState } from "react";
import { Mail, MapPin, Send, Loader2, CheckCircle2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";

export default function ContactSupportPage() {
  const { user } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [category, setCategory] = useState("Ticket & Order Support");
  const [orderReference, setOrderReference] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await apiRequest("/api/v1/support/contact", {
        method: "POST",
        skipAuth: true,
        body: {
          fullName: fullName.trim(),
          email: email.trim(),
          category,
          ...(orderReference.trim() ? { orderReference: orderReference.trim() } : {}),
          message: message.trim(),
        },
      });
      setSent(true);
    } catch {
      const subject = encodeURIComponent(`[Slotty Support] ${category}`);
      const body = encodeURIComponent(
        `Name: ${fullName}\nEmail: ${email}\nOrder Ref: ${orderReference || "N/A"}\n\n${message}`
      );
      window.location.href = `mailto:support@slotty.africa?subject=${subject}&body=${body}`;
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white py-12 px-4">
      <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 space-y-5">
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Support &amp; Enquiries
          </p>
          <h1 className="text-3xl font-black tracking-tight">Contact Slotty Support</h1>
          <p className="text-sm text-white/70 leading-relaxed">
            Need help with a ticket, Paystack order verification, NDPA privacy request, or host
            onboarding? Reach out to our Lagos support team.
          </p>

          <div className="space-y-3 pt-2 text-xs font-mono text-white/80">
            <div className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-[#9ee04a]" />
              <span>support@slotty.africa</span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 text-[#9ee04a]" />
              <span>Lagos, Federal Republic of Nigeria</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-7">
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6">
            {sent ? (
              <div className="py-8 text-center space-y-3">
                <CheckCircle2 className="h-10 w-10 text-[#9ee04a] mx-auto" />
                <h2 className="text-lg font-extrabold">Message Dispatched</h2>
                <p className="text-xs text-white/65 max-w-sm mx-auto">
                  Thank you for contacting Slotty Africa Limited. Our team responds via email at{" "}
                  <span className="text-[#9ee04a]">{email}</span>.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono font-bold mb-1.5">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono font-bold mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono font-bold mb-1.5">Topic *</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                    >
                      <option>Ticket &amp; Order Support</option>
                      <option>Host Onboarding &amp; Payouts</option>
                      <option>Privacy / NDPA Data Request</option>
                      <option>Report Fraud or Abuse</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-mono font-bold mb-1.5">
                      Order Reference (Optional)
                    </label>
                    <input
                      type="text"
                      value={orderReference}
                      onChange={(e) => setOrderReference(e.target.value)}
                      placeholder="SLT-ORD-..."
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">Message *</label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-black flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>Send Message</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
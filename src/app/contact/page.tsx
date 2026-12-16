"use client";

import { useState } from "react";
import { Mail, MapPin, Send, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";

type SupportMessageType = "CONTACT" | "COMPLAINT";
type SupportCategory =
  | "PAYMENT"
  | "TICKETS"
  | "REFUND"
  | "EVENT"
  | "HOST"
  | "ACCOUNT"
  | "PRIVACY"
  | "PARTNERSHIP"
  | "OTHER";

const CATEGORY_OPTIONS: { value: SupportCategory; label: string }[] = [
  { value: "TICKETS", label: "Tickets & Check-in" },
  { value: "PAYMENT", label: "Payment & Paystack Verification" },
  { value: "REFUND", label: "Refunds & Cancellations" },
  { value: "EVENT", label: "Event Listing Issue" },
  { value: "HOST", label: "Host Onboarding & Payouts" },
  { value: "ACCOUNT", label: "Account & Login" },
  { value: "PRIVACY", label: "Privacy / NDPA Data Request" },
  { value: "PARTNERSHIP", label: "Partnerships & Media" },
  { value: "OTHER", label: "Other Enquiry" },
];

export default function ContactSupportPage() {
  const { user } = useAuth();
  const [type, setType] = useState<SupportMessageType>("CONTACT");
  const [name, setName] = useState(user?.fullName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [category, setCategory] = useState<SupportCategory>("TICKETS");
  const [subject, setSubject] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [details, setDetails] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot field — must remain empty
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      await apiRequest("/api/v1/support/messages", {
        method: "POST",
        skipAuth: true,
        body: {
          type,
          category,
          subject: subject.trim(),
          details: details.trim(),
          name: name.trim(),
          email: email.trim(),
          ...(orderReference.trim() ? { orderReference: orderReference.trim() } : {}),
          website,
        },
      });
      setSent(true);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Could not send message right now. Please try again or email support@slotty.africa."
      );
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
                <h2 className="text-lg font-extrabold">
                  {type === "COMPLAINT" ? "Complaint Logged" : "Message Dispatched"}
                </h2>
                <p className="text-xs text-white/65 max-w-sm mx-auto">
                  Thank you for contacting Slotty Africa Limited. Our team responds via email at{" "}
                  <span className="text-[#9ee04a]">{email}</span>.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {errorMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Hidden bot honeypot */}
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#161616] p-1">
                  {(["CONTACT", "COMPLAINT"] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setType(item)}
                      className={`rounded-lg py-2 text-xs font-mono font-bold uppercase tracking-wider transition ${
                        type === item
                          ? "bg-[#9ee04a] text-black"
                          : "text-white/60 hover:text-white"
                      }`}
                    >
                      {item === "CONTACT" ? "General Enquiry" : "File a Complaint"}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono font-bold mb-1.5">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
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
                      onChange={(e) => setCategory(e.target.value as SupportCategory)}
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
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
                      placeholder="SLT-7K3M9QX2AB"
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">Subject *</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary of your request"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">Details *</label>
                  <textarea
                    rows={4}
                    required
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Include dates, event name, or Paystack reference if applicable..."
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
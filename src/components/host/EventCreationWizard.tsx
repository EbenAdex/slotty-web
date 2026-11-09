"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  MapPin,
  Ticket,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Sparkles,
  Info,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { CustomQuestionsBuilder } from "@/components/events/CustomQuestionsBuilder";
import { CustomQuestion } from "@/services/customQuestions";

interface TicketTierForm {
  id: string;
  name: string;
  price: number;
  quantity: number;
  description: string;
}

export function EventCreationWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Form State
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Concert & Festival");
  const [description, setDescription] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("18:00");
  const [venueName, setVenueName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Lagos");
const [refundPolicy, setRefundPolicy] = useState<"NO_REFUNDS" | "UP_TO_48H" | "HOST_DISCRETION">("NO_REFUNDS");
const [customQuestions, setCustomQuestions] = useState<CustomQuestion[]>([]);

  const [ticketTiers, setTicketTiers] = useState<TicketTierForm[]>([
    {
      id: "tier-1",
      name: "General Admission",
      price: 10000,
      quantity: 500,
      description: "Standard event pass",
    },
    {
      id: "tier-2",
      name: "VIP Access",
      price: 35000,
      quantity: 100,
      description: "Priority express entry and lounge access",
    },
  ]);

  // Hard capacity auto-calculation
  const totalCapacity = ticketTiers.reduce((sum, tier) => sum + (Number(tier.quantity) || 0), 0);

  const handleAddTier = () => {
    setTicketTiers((prev) => [
      ...prev,
      {
        id: "tier-" + Math.random().toString(36).substring(2, 7),
        name: "",
        price: 0,
        quantity: 50,
        description: "",
      },
    ]);
  };

  const handleRemoveTier = (id: string) => {
    if (ticketTiers.length === 1) return;
    setTicketTiers((prev) => prev.filter((t) => t.id !== id));
  };

  const handleUpdateTier = (id: string, field: keyof TicketTierForm, value: any) => {
    setTicketTiers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
    );
  };

  const handlePublish = async () => {
    setIsSubmitting(true);
    try {
      // API payload dispatch simulation
      await new Promise((resolve) => setTimeout(resolve, 1200));
      setIsSuccess(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-6">
        <div className="h-16 w-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="h-10 w-10" />
        </div>
        <div className="space-y-2">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Event Published Successfully!</h2>
          <p className="text-sm text-slate-600">
            "{title}" is now live on Slotty with a verified maximum capacity limit of{" "}
            <strong>{totalCapacity.toLocaleString()} attendees</strong>.
          </p>
        </div>
        <div className="pt-4 flex items-center justify-center gap-4">
          <button
            onClick={() => router.push("/dashboard")}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl text-xs transition-colors"
          >
            Go to Host Dashboard
          </button>
          <button
            onClick={() => {
              setIsSuccess(false);
              setCurrentStep(1);
            }}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 px-6 rounded-xl text-xs transition-colors"
          >
            Create Another Event
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 space-y-8">
      {/* Wizard Header Progress Bar */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500">
          <span>Step {currentStep} of 4</span>
          <span className="text-emerald-600">
            {currentStep === 1 && "Basic Information"}
            {currentStep === 2 && "Date & Location"}
            {currentStep === 3 && "Ticket Tiers & Hard Capacity"}
            {currentStep === 4 && "Review & Publish"}
          </span>
        </div>

        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${(currentStep / 4) * 100}%` }}
          />
        </div>
      </div>

      {/* Step 1: Basic Event Details */}
      {currentStep === 1 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-extrabold text-slate-900">Event Overview</h2>
            <p className="text-xs text-slate-500">Enter your main event title, category, and cover banner.</p>
          </div>

<div className="space-y-1.5 pt-2">
  <label className="font-semibold text-slate-700 block">Event Refund Policy</label>
  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
    {[
      { id: "NO_REFUNDS", title: "Strict No Refunds", desc: "All sales are final (Default)" },
      { id: "UP_TO_48H", title: "48-Hour Pre-Event", desc: "Reversals allowed up to 48h before doors open" },
      { id: "HOST_DISCRETION", title: "Host Discretion", desc: "Case-by-case manual host approval" },
    ].map((policy) => (
      <button
        key={policy.id}
        type="button"
        onClick={() => setRefundPolicy(policy.id as any)}
        className={`p-3 rounded-2xl border text-left space-y-1 transition-all ${
          refundPolicy === policy.id
            ? "border-emerald-600 bg-emerald-50/40 text-emerald-900"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        <strong className="block text-xs font-bold">{policy.title}</strong>
        <span className="block text-[10px] text-slate-500">{policy.desc}</span>
      </button>
    ))}
  </div>
</div>
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700">Event Title</label>
              <input
                type="text"
                placeholder="e.g. Detty December Wave: Lagos Live"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 font-semibold"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Concert & Festival">Concert & Festival</option>
                  <option value="Tech & Business">Tech & Business</option>
                  <option value="Nightlife & Party">Nightlife & Party</option>
                  <option value="Culture & Arts">Culture & Arts</option>
                  <option value="Sports & Fitness">Sports & Fitness</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Cover Banner Image URL</label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/photo-..."
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700">Event Description</label>
              <textarea
                rows={4}
                placeholder="Provide event schedule details, VIP inclusions, dress code, and entry guidelines..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-4 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Date & Location */}
      {currentStep === 2 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-extrabold text-slate-900">Date, Time & Venue</h2>
            <p className="text-xs text-slate-500">Set the physical venue address and schedule time.</p>
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Event Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Doors Open Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700">Venue Name</label>
              <input
                type="text"
                placeholder="e.g. Eko Convention Centre"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="font-semibold text-slate-700">Street Address</label>
                <input
                  type="text"
                  placeholder="Plot 1415 Victoria Island"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">City / State</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Ticket Tiers & Hard Capacity */}
      {currentStep === 3 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-2">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Ticket Tiers & Capacity Limit</h2>
              <p className="text-xs text-slate-500">Configure ticket pricing and hard inventory allocations.</p>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-2xl text-xs text-right">
              <span className="text-[10px] text-emerald-700 uppercase font-bold block">Calculated Venue Capacity</span>
              <strong className="text-base font-black text-emerald-800">{totalCapacity.toLocaleString()} Tickets</strong>
            </div>
          </div>
<div className="pt-4 border-t border-slate-100">
  <CustomQuestionsBuilder
    questions={customQuestions}
    onChange={(updated) => setCustomQuestions(updated)}
  />
</div>
          <div className="space-y-4">
            {ticketTiers.map((tier, index) => (
              <div key={tier.id} className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Tier #{index + 1}</span>
                  {ticketTiers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTier(tier.id)}
                      className="text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-1">
                    <label className="font-semibold text-slate-700">Tier Name</label>
                    <input
                      type="text"
                      placeholder="e.g. VIP Access Pass"
                      value={tier.name}
                      onChange={(e) => handleUpdateTier(tier.id, "name", e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Price (₦)</label>
                    <input
                      type="number"
                      placeholder="0 for Free"
                      value={tier.price}
                      onChange={(e) => handleUpdateTier(tier.id, "price", Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Quantity (Hard Limit)</label>
                    <input
                      type="number"
                      value={tier.quantity}
                      onChange={(e) => handleUpdateTier(tier.id, "quantity", Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddTier}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-dashed border-emerald-300 text-emerald-700 font-bold text-xs bg-emerald-50/50 hover:bg-emerald-50 transition-colors"
            >
              <Plus className="h-4 w-4" /> Add Ticket Tier
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Review & Publish */}
      {currentStep === 4 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-extrabold text-slate-900">Review & Publish Event</h2>
            <p className="text-xs text-slate-500">Confirm event details, tier capacity caps, and platform fees.</p>
          </div>

          <div className="space-y-4 text-xs">
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex justify-between">
                <span className="text-slate-500">Event Title:</span>
                <strong className="text-slate-900">{title || "Untitled Event"}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date & Venue:</span>
                <strong className="text-slate-900">{startDate || "TBD"} @ {venueName || "TBD"}, {city}</strong>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold">
                <span className="text-slate-700">Total Hard Capacity:</span>
                <span className="text-emerald-700">{totalCapacity.toLocaleString()} Attendees</span>
              </div>
            </div>

            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3 text-emerald-900">
              <Info className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold block">Slotty Fee Transparent Rule:</span>
                <p className="text-[11px] text-emerald-800">
                  Free tickets carry ₦0 fee. Paid tickets incur a 0.5% + ₦50 platform service fee automatically deducted at settlement.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Wizard Navigation Controls */}
      <div className="flex items-center justify-between pt-4">
        {currentStep > 1 ? (
          <button
            type="button"
            onClick={() => setCurrentStep((prev) => prev - 1)}
            className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        ) : <div />}

        {currentStep < 4 ? (
          <button
            type="button"
            onClick={() => setCurrentStep((prev) => prev + 1)}
            disabled={currentStep === 1 && !title.trim()}
            className="inline-flex items-center gap-1.5 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white transition-colors disabled:opacity-50 shadow-lg"
          >
            Next Step <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handlePublish}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-8 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-extrabold text-white transition-colors disabled:opacity-50 shadow-xl"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Publish Event Now</span>}
          </button>
        )}
      </div>
    </div>
  );
}
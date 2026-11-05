"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, Calendar, MapPin, Ticket, ShieldAlert, Loader2, ArrowRight, ArrowLeft, AlertCircle } from "lucide-react";
import { createEventSchema, CreateEventInput } from "@/lib/validators/event";
import { formatCurrency } from "@/lib/utils";

export function EventWizard() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    trigger,
    formState: { errors },
  } = useForm<CreateEventInput>({
    resolver: zodResolver(createEventSchema),
    defaultValues: {
      title: "",
      description: "",
      category: "Music",
      venue: "",
      city: "Lagos",
      isVirtual: false,
      startDate: "",
      endDate: "",
      bannerUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&q=80",
      ticketTiers: [
        { name: "General Admission", price: 5000, capacity: 200, maxPerOrder: 5 },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "ticketTiers",
  });

  const watchedTiers = watch("ticketTiers") || [];
  const totalEventCapacity = watchedTiers.reduce((acc, t) => acc + (Number(t.capacity) || 0), 0);

  // Step Validation Helpers
  const goToStep2 = async () => {
    const isValid = await trigger(["title", "description", "category", "bannerUrl"]);
    if (isValid) setStep(2);
  };

  const goToStep3 = async () => {
    const isValid = await trigger(["startDate", "endDate", "venue", "city"]);
    if (isValid) setStep(3);
  };

  const goToStep4 = async () => {
    const isValid = await trigger(["ticketTiers"]);
    if (isValid) setStep(4);
  };

  const onSubmit = async (data: CreateEventInput) => {
    setIsPublishing(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/v1/events/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.message || "Failed to create event.");

      router.push(`/events/${result.data.slug}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsPublishing(false);
    }
  };

  const hasFormErrors = Object.keys(errors).length > 0;

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-6">
      {/* Wizard Progress Bar */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 text-xs font-semibold text-slate-500">
        <span className={step === 1 ? "text-emerald-600 font-bold" : ""}>1. Basic Details</span>
        <span>→</span>
        <span className={step === 2 ? "text-emerald-600 font-bold" : ""}>2. Date & Venue</span>
        <span>→</span>
        <span className={step === 3 ? "text-emerald-600 font-bold" : ""}>3. Capacity & Tiers</span>
        <span>→</span>
        <span className={step === 4 ? "text-emerald-600 font-bold" : ""}>4. Review & Publish</span>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
        {/* STEP 1: Basic Details */}
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Event Overview</h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Event Title</label>
              <input
                type="text"
                placeholder="e.g. Lagos Tech Fest 2026"
                {...register("title")}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {errors.title && <p className="text-xs text-red-600">{errors.title.message}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Category</label>
              <select
                {...register("category")}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
              >
                {["Music", "Nightlife", "Tech", "Arts", "Food & Drink", "Business"].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Description</label>
              <textarea
                rows={4}
                placeholder="Describe your event, performance lineup, guidelines (min 20 characters)..."
                {...register("description")}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {errors.description && <p className="text-xs text-red-600">{errors.description.message}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Banner Image URL</label>
              <input
                type="url"
                {...register("bannerUrl")}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {errors.bannerUrl && <p className="text-xs text-red-600">{errors.bannerUrl.message}</p>}
            </div>

            <button
              type="button"
              onClick={goToStep2}
              className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-colors mt-4"
            >
              <span>Next: Date & Location</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* STEP 2: Date & Venue */}
        {step === 2 && (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Date & Location</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Start Date & Time</label>
                <div className="relative">
                  <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="datetime-local"
                    {...register("startDate")}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                {errors.startDate && <p className="text-xs text-red-600">{errors.startDate.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">End Date & Time</label>
                <div className="relative">
                  <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="datetime-local"
                    {...register("endDate")}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                {errors.endDate && <p className="text-xs text-red-600">{errors.endDate.message}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Venue Address</label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="e.g. Landmark Centre, VI"
                    {...register("venue")}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                {errors.venue && <p className="text-xs text-red-600">{errors.venue.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">City</label>
                <input
                  type="text"
                  placeholder="e.g. Lagos"
                  {...register("city")}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {errors.city && <p className="text-xs text-red-600">{errors.city.message}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="isVirtual"
                {...register("isVirtual")}
                className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
              />
              <label htmlFor="isVirtual" className="text-xs font-medium text-slate-700">
                This is a virtual / online event
              </label>
            </div>

            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="w-1/3 flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 px-4 rounded-xl text-sm transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={goToStep3}
                className="w-2/3 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-colors"
              >
                <span>Next: Capacity & Tiers</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Ticket Tiers & Hard Capacity Caps */}
        {step === 3 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Ticket Tiers & Venue Capacity</h3>
                <p className="text-xs text-slate-500">
                  Total event capacity is strictly calculated from the sum of tier caps.
                </p>
              </div>

              <div className="text-right">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Event Capacity</span>
                <p className="text-xl font-extrabold text-emerald-600">{totalEventCapacity} Spots</p>
              </div>
            </div>

            <div className="space-y-4">
              {fields.map((field, index) => (
                <div key={field.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3 relative">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-700">Tier #{index + 1}</span>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="text-red-500 hover:text-red-700 text-xs font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove Tier</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">Tier Name</label>
                      <input
                        type="text"
                        placeholder="e.g. VIP Access"
                        {...register(`ticketTiers.${index}.name` as const)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">Price (₦)</label>
                      <input
                        type="number"
                        min={0}
                        placeholder="0 for free"
                        {...register(`ticketTiers.${index}.price` as const, { valueAsNumber: true })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">Hard Cap (Qty)</label>
                      <input
                        type="number"
                        min={1}
                        placeholder="e.g. 100"
                        {...register(`ticketTiers.${index}.capacity` as const, { valueAsNumber: true })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => append({ name: "", price: 0, capacity: 50, maxPerOrder: 5 })}
                className="w-full border-2 border-dashed border-slate-300 hover:border-emerald-600 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>Add Another Ticket Tier</span>
              </button>
            </div>

            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 p-3 rounded-xl text-xs text-amber-800">
              <ShieldAlert className="h-4 w-4 text-amber-600 flex-shrink-0" />
              <span>
                Capacity locks are strictly enforced by Slotty. Expanding total capacity after ticket sales start requires admin approval.
              </span>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-1/3 flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 px-4 rounded-xl text-sm transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={goToStep4}
                className="w-2/3 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-colors"
              >
                <span>Next: Review & Publish</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Review & Publish */}
        {step === 4 && (
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-slate-900">Review Event Settings</h3>

            {hasFormErrors && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-700 space-y-1">
                <div className="flex items-center gap-2 font-bold text-red-800">
                  <AlertCircle className="h-4 w-4" />
                  <span>Please fix the following validation errors before publishing:</span>
                </div>
                <ul className="list-disc pl-6 space-y-0.5">
                  {errors.title && <li>Title: {errors.title.message}</li>}
                  {errors.description && <li>Description: {errors.description.message}</li>}
                  {errors.venue && <li>Venue: {errors.venue.message}</li>}
                  {errors.startDate && <li>Start Date: {errors.startDate.message}</li>}
                  {errors.endDate && <li>End Date: {errors.endDate.message}</li>}
                </ul>
              </div>
            )}

            <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4 text-xs">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Event Title</span>
                  <p className="text-sm font-bold text-slate-900">{watch("title") || "Untitled Event"}</p>
                </div>
                <span className="bg-emerald-100 text-emerald-800 font-bold text-[10px] px-2.5 py-0.5 rounded-full">
                  {watch("category")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">Total Capacity:</span>
                  <p className="text-sm font-bold text-emerald-600">{totalEventCapacity} Seats</p>
                </div>
                <div>
                  <span className="font-semibold text-slate-800">Location:</span>
                  <p className="truncate">{watch("venue") || "Not set"}, {watch("city")}</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <span className="font-semibold text-slate-800">Configured Tiers:</span>
                <ul className="mt-1.5 space-y-1">
                  {watchedTiers.map((t, idx) => (
                    <li key={idx} className="flex justify-between text-slate-700">
                      <span>{t.name || "Tier"} ({t.capacity} qty)</span>
                      <span className="font-bold">{t.price > 0 ? formatCurrency(Number(t.price)) : "Free"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="w-1/3 flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 px-4 rounded-xl text-sm transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={isPublishing}
                className="w-2/3 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-sm transition-colors disabled:opacity-50"
              >
                {isPublishing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Ticket className="h-4 w-4" />
                    <span>Publish Event Live</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
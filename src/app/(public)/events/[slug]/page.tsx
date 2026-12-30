"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calendar,
  MapPin,
  ShieldCheck,
  Minus,
  Plus,
  Loader2,
  ArrowLeft,
  Lock,
  ExternalLink,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";
import {
  CheckoutResponseDto,
  EventDetailDto,
  formatNairaFromMinor,
} from "@/types/api";
import Image from "next/image";
import { ReportEventButton } from "@/components/events/ReportEventButton";
import { HostTrustCard } from "@/components/host/HostTrustCard";
import { SlottyVerifiedBadge } from "@/components/shared/SlottyVerifiedBadge";
import { DirectorCodeInput } from "@/components/shared/DirectorCodeInput";
import {
  extractOrderDirectorDiscount,
  getDirectorCodeErrorMessage,
  isInvalidDirectorCodeError,
  saveOrderDirectorDiscount,
} from "@/lib/director-codes";
import type { ValidatedDirectorCode } from "@/types/director-codes";
import { getEffectiveEventStatus, hasEventEnded } from "@/lib/event-expiry";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `slt-${crypto.randomUUID()}`;
  }
  return `slt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function EventDetailAndCheckoutPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [event, setEvent] = useState<EventDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Ticket quantities keyed by ticketTypeId
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [validatedDirectorCode, setValidatedDirectorCode] =
    useState<ValidatedDirectorCode | null>(null);
  const [directorCodeResetKey, setDirectorCodeResetKey] = useState(0);
  const lastDirectorCodeRef = useRef<string | null>(null);

  const handleDirectorCodeValidated = useCallback(
    (result: ValidatedDirectorCode | null) => {
      const nextCode = result?.code ?? null;
      setValidatedDirectorCode(result);
      if (lastDirectorCodeRef.current !== nextCode) {
        lastDirectorCodeRef.current = nextCode;
        setIdempotencyKey(generateIdempotencyKey());
      }
    },
    []
  );

  useEffect(() => {
    if (user) {
      if (!buyerName && user.fullName) setBuyerName(user.fullName);
      if (!buyerEmail && user.email) setBuyerEmail(user.email);
      if (!buyerPhone && user.phone) setBuyerPhone(user.phone);
    }
  }, [user, buyerName, buyerEmail, buyerPhone]);

  useEffect(() => {
    if (!params?.slug) return;
    setLoading(true);
    setLoadError(null);

    apiRequest<EventDetailDto>(`/api/v1/events/${encodeURIComponent(params.slug)}`, {
      skipAuth: true,
    })
      .then((data) => {
        setEvent(data);
      })
      .catch((err) => {
        setLoadError(err instanceof ApiError ? err.message : "Event not found.");
      })
      .finally(() => setLoading(false));
  }, [params?.slug]);

  const updateQuantity = (ticketTypeId: string, delta: number) => {
    if (!event) return;
    const status = getEffectiveEventStatus(event);
    if (status !== "PUBLISHED" || hasEventEnded(event)) {
      return;
    }
    const tier = event.ticketTypes.find((t) => t.id === ticketTypeId);
    if (!tier || tier.saleState !== "ON_SALE") return;

    setQuantities((prev) => {
      const current = prev[ticketTypeId] || 0;
      let next = current + delta;

      if (delta > 0 && current === 0) {
        next = Math.max(1, tier.minPerOrder || 1);
      } else if (delta < 0 && next < (tier.minPerOrder || 1)) {
        next = 0;
      }

      const ceiling = Math.min(tier.remaining, tier.maxPerOrder || 10);
      next = Math.max(0, Math.min(next, ceiling));

      return { ...prev, [ticketTypeId]: next };
    });
    // Rotate idempotency key when cart composition changes
    setIdempotencyKey(generateIdempotencyKey());
  };

  const selectedItems = useMemo(() => {
    if (!event) return [];
    return event.ticketTypes
      .map((tier) => ({
        tier,
        quantity: quantities[tier.id] || 0,
      }))
      .filter((entry) => entry.quantity > 0);
  }, [event, quantities]);

  const subtotalMinor = useMemo(() => {
    return selectedItems.reduce((sum, item) => sum + item.tier.priceMinor * item.quantity, 0);
  }, [selectedItems]);

  const displayedTotalMinor =
    validatedDirectorCode?.finalTotalMinor ?? subtotalMinor;

  const totalTickets = useMemo(() => {
    return selectedItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [selectedItems]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setCheckoutError(null);
    const status = getEffectiveEventStatus(event);
    if (status !== "PUBLISHED" || hasEventEnded(event)) {
      setCheckoutError("Ticket sales are unavailable because this event is no longer active.");
      return;
    }

    if (selectedItems.length === 0) {
      setCheckoutError("Select at least one ticket pass before proceeding.");
      return;
    }

    if (!buyerName.trim() || !buyerEmail.trim()) {
      setCheckoutError("Enter your full name and email address for ticket delivery.");
      return;
    }

    for (const q of event.customQuestions || []) {
      if (q.required && !answers[q.key]?.trim()) {
        setCheckoutError(`Please answer the required question: "${q.label}".`);
        return;
      }
    }

    setCheckingOut(true);
    try {
      const formattedAnswers = (event.customQuestions || [])
        .filter((q) => answers[q.key]?.trim())
        .map((q) => ({ key: q.key, value: answers[q.key].trim() }));

      const response = await apiRequest<CheckoutResponseDto>("/api/v1/checkout", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
        body: {
          eventId: event.id,
          items: selectedItems.map((i) => ({
            ticketTypeId: i.tier.id,
            quantity: i.quantity,
          })),
          buyer: {
            name: buyerName.trim(),
            email: buyerEmail.trim(),
            ...(buyerPhone.trim() ? { phone: buyerPhone.trim() } : {}),
          },
          ...(formattedAnswers.length > 0 ? { answers: formattedAnswers } : {}),
          ...(validatedDirectorCode
            ? { directorCode: validatedDirectorCode.code }
            : {}),
        },
      });

      const orderReference = response.order?.reference || "";
      const appliedDiscount = extractOrderDirectorDiscount(response);
      if (orderReference && appliedDiscount) {
        saveOrderDirectorDiscount(orderReference, appliedDiscount);
      }

      if (response.payment?.authorizationUrl) {
        window.location.href = response.payment.authorizationUrl;
        return;
      }

      // Free order confirmed immediately
      router.push(`/orders/${encodeURIComponent(orderReference)}`);
    } catch (err) {
      if (isInvalidDirectorCodeError(err)) {
        lastDirectorCodeRef.current = null;
        setValidatedDirectorCode(null);
        setDirectorCodeResetKey((prev) => prev + 1);
        setIdempotencyKey(generateIdempotencyKey());
        setCheckoutError(
          getDirectorCodeErrorMessage(
            err,
            "That director code is no longer valid. Try another code or continue without one."
          )
        );
        return;
      }
      setCheckoutError(
        err instanceof ApiError ? err.message : "Checkout failed. Please review your selection."
      );
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center gap-2 font-mono text-xs">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Loading event details...</span>
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <div className="min-h-screen bg-[#070707] text-white py-16 px-4">
        <div className="max-w-xl mx-auto rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 space-y-4">
          <p className="text-sm font-mono text-rose-300">{loadError || "Event unavailable."}</p>
          <Link
            href="/events"
            className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#9ee04a] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to All Events</span>
          </Link>
        </div>
      </div>
    );
  }

  const startDate = new Date(event.startAt);
  const endDate = new Date(event.endAt);
  const effectiveStatus = getEffectiveEventStatus(event);
  const eventEnded = hasEventEnded(event);
  const eventIsAvailable = effectiveStatus === "PUBLISHED" && !eventEnded;
  const completedBadge =
    effectiveStatus === "CANCELLED" || effectiveStatus === "SUSPENDED"
      ? effectiveStatus
      : "COMPLETED";

  return (
    <div className="min-h-screen bg-[#070707] text-white py-8 px-4">
      <div className="max-w-6xl mx-auto space-y-8">
        <Link
          href="/events"
          className="inline-flex items-center gap-2 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Explore Events</span>
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Event Info */}
          <div className="lg:col-span-7 space-y-6">
            {event.bannerUrl && (
              <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#121212] relative">
                <Image
                  src={event.bannerUrl}
                  alt={event.title}
                  fill
                  unoptimized
                  className="object-cover"
                />
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {event.category?.name && (
                  <span className="px-3 py-1 rounded-lg bg-[#9ee04a]/15 border border-[#9ee04a]/40 text-xs font-mono font-bold uppercase text-[#9ee04a]">
                    {event.category.name}
                  </span>
                )}
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-mono uppercase ${
                    eventEnded
                      ? "bg-zinc-500/20 border border-zinc-500/40 text-zinc-300"
                      : effectiveStatus === "CANCELLED" || effectiveStatus === "SUSPENDED"
                      ? "bg-rose-500/15 border border-rose-500/40 text-rose-300"
                      : "bg-white/10 text-white/80"
                  }`}
                >
                  {eventEnded ? completedBadge : effectiveStatus.replaceAll("_", " ")}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {event.title}
              </h1>

              {event.host && (
                <div className="flex items-center gap-2 text-xs font-mono text-white/75">
                  <span>Hosted by</span>
                  <strong className="text-white">{event.host.displayName}</strong>
                  {event.host.isVerified && (
                    <SlottyVerifiedBadge variant="icon" size="sm" />
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-white/10 bg-[#0f0f0f] p-5">
              <div className="flex items-start gap-3">
                <Calendar className="h-5 w-5 text-[#9ee04a] shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-mono uppercase text-white/50">Date &amp; Time ({event.timezone})</p>
                  <p className="font-bold text-white">
                    {startDate.toLocaleDateString("en-NG", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                  <p className="text-white/70">
                    {startDate.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })} –{" "}
                    {endDate.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-[#9ee04a] shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-mono uppercase text-white/50">Location</p>
                  {event.isVirtual ? (
                    <p className="font-bold text-white">Online Virtual Experience</p>
                  ) : (
                    <>
                      <p className="font-bold text-white">{event.venue?.name || event.venueName}</p>
                      <p className="text-white/70">
                        {[event.venue?.address, event.venue?.city || event.city]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                      {event.venue?.mapUrl && (
                        <a
                          href={event.venue.mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#9ee04a] hover:underline pt-0.5"
                        >
                          <span>Open Map</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-3">
              <h2 className="text-base font-extrabold text-white">About This Experience</h2>
              <p className="text-sm text-white/80 whitespace-pre-line leading-relaxed">
                {event.description}
              </p>
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-white/60">
                <div>
                  Refund Policy: <span className="text-white">{event.refundPolicy.summary}</span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {event.hostProfile && (
                <HostTrustCard
                  hostId={event.hostProfile.hostId}
                  displayName={event.hostProfile.displayName}
                  organisationName={event.hostProfile.organisationName}
                  bio={event.hostProfile.bio}
                  isVerified={event.hostProfile.isVerified}
                  socials={event.hostProfile.socials}
                />
              )}
              {event.id && (
                <ReportEventButton
                  eventId={event.id}
                  eventTitle={event.title}
                />
              )}
            </div>
          </div>

          {/* Right Column: Ticket Selection & Checkout */}
          <form
            onSubmit={handleCheckout}
            className="lg:col-span-5 rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-6 sticky top-20"
          >
            <div>
              <h2 className="text-xl font-extrabold text-white">Select Tickets</h2>
              <p className="text-xs text-white/60 mt-0.5">
                10-minute reservation hold during checkout •{" "}
                {event.feeBearer === "BUYER"
                  ? "Service fee added at payment"
                  : "Zero buyer service fees"}
              </p>
            </div>

            {!eventIsAvailable && (
              <div className="rounded-xl border border-zinc-500/40 bg-zinc-500/10 px-4 py-3 text-xs font-mono text-zinc-200">
                {eventEnded
                  ? "This event has ended. Ticket sales are now closed."
                  : effectiveStatus === "CANCELLED"
                  ? "This event has been cancelled. Ticket sales are closed."
                  : effectiveStatus === "SUSPENDED"
                  ? "This event is currently suspended. Ticket sales are paused."
                  : "Ticket sales are currently unavailable for this event."}
              </div>
            )}

            {/* Ticket Tiers */}
            <div className="space-y-3">
              {event.ticketTypes.map((tier) => {
                const qty = eventIsAvailable ? quantities[tier.id] || 0 : 0;
                const available =
                  eventIsAvailable &&
                  tier.saleState === "ON_SALE" &&
                  tier.remaining > 0;

                return (
                  <div
                    key={tier.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      qty > 0
                        ? "border-[#9ee04a] bg-[#9ee04a]/10"
                        : "border-white/10 bg-[#151515]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-bold text-sm text-white">{tier.name}</p>
                        {tier.description && (
                          <p className="text-xs text-white/60">{tier.description}</p>
                        )}
                        <p className="font-mono text-sm font-extrabold text-[#9ee04a]">
                          {tier.priceMinor === 0 ? "FREE" : formatNairaFromMinor(tier.priceMinor)}
                        </p>
                        <p className="text-[11px] font-mono text-white/50">
                          {available
                            ? `${tier.remaining} remaining`
                            : eventEnded
                            ? "Sales Closed"
                            : !eventIsAvailable
                            ? "Unavailable"
                            : tier.saleState.replaceAll("_", " ")}
                        </p>
                      </div>

                      {available ? (
                        <div className="flex items-center gap-2 bg-black/50 border border-white/15 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateQuantity(tier.id, -1)}
                            disabled={qty === 0}
                            aria-label={`Decrease ${tier.name}`}
                            className="p-1.5 rounded-lg text-white hover:bg-white/10 disabled:opacity-30"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold">{qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(tier.id, 1)}
                            disabled={qty >= Math.min(tier.remaining, tier.maxPerOrder || 10)}
                            aria-label={`Increase ${tier.name}`}
                            className="p-1.5 rounded-lg text-[#9ee04a] hover:bg-white/10 disabled:opacity-30"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="px-2.5 py-1 rounded bg-white/10 text-[10px] font-mono uppercase text-white/60">
                          {eventEnded
                            ? "Closed"
                            : effectiveStatus === "CANCELLED"
                            ? "Cancelled"
                            : effectiveStatus === "SUSPENDED"
                            ? "Paused"
                            : tier.saleState === "SOLD_OUT"
                            ? "Sold Out"
                            : "Unavailable"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {eventIsAvailable && totalTickets > 0 && (
              <DirectorCodeInput
                key={`event-director-code-${directorCodeResetKey}`}
                context="checkout"
                initialCode={validatedDirectorCode?.code}
                eventId={event.id}
                subtotalMinor={subtotalMinor}
                currency={event.currency}
                disabled={checkingOut}
                onValidated={handleDirectorCodeValidated}
              />
            )}

            {/* Attendee Details */}
            {eventIsAvailable && totalTickets > 0 && (
              <div className="space-y-3 pt-2 border-t border-white/10">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#9ee04a] font-bold">
                  Ticket Delivery Details
                </h3>

                <div>
                  <label className="block text-xs font-mono text-white/80 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Attendee full name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-white/80 mb-1">
                    Email Address (for QR &amp; PDF Ticket) *
                  </label>
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-white/80 mb-1">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="08031234567"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>

                {/* Custom Event Questions */}
                {(event.customQuestions || []).map((q) => (
                  <div key={q.key}>
                    <label className="block text-xs font-mono text-white/80 mb-1">
                      {q.label} {q.required ? "*" : ""}
                    </label>
                    {q.type === "SELECT" ? (
                      <select
                        required={q.required}
                        value={answers[q.key] || ""}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                      >
                        <option value="">Select an option</option>
                        {q.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={q.type === "NUMBER" ? "number" : "text"}
                        required={q.required}
                        value={answers[q.key] || ""}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {checkoutError && (
              <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono">
                {checkoutError}
              </div>
            )}

            {/* Summary & Submit */}
            <div className="pt-3 border-t border-white/10 space-y-4">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-white/60">
                  Selected Passes ({eventIsAvailable ? totalTickets : 0})
                </span>
                <span className="text-lg font-black text-white">
                  {!eventIsAvailable
                    ? "CLOSED"
                    : displayedTotalMinor === 0
                    ? "FREE"
                    : formatNairaFromMinor(displayedTotalMinor)}
                </span>
              </div>

              <button
                type="submit"
                disabled={checkingOut || totalTickets === 0 || !eventIsAvailable}
                className="w-full py-3.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 disabled:cursor-not-allowed text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
              >
                {checkingOut ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Reserving Tickets...</span>
                  </>
                ) : !eventIsAvailable ? (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>
                      {eventEnded
                        ? "Event Ended • Sales Closed"
                        : effectiveStatus === "CANCELLED"
                        ? "Event Cancelled • Sales Closed"
                        : effectiveStatus === "SUSPENDED"
                        ? "Event Suspended"
                        : "Ticket Sales Unavailable"}
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>
                      {displayedTotalMinor === 0 ? "Confirm Free Registration" : "Proceed to Paystack"}
                    </span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-white/50">
                <ShieldCheck className="h-4 w-4 text-[#9ee04a]" />
                <span>Idempotent Checkout • Instant QR Issuance</span>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
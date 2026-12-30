"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Minus,
  Plus,
  Ticket,
  User,
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import { apiRequest, ApiError } from "@/lib/api-client";
import { calculateServiceFee } from "@/lib/checkout-fees";
import {
  extractOrderDirectorDiscount,
  getDirectorCodeErrorMessage,
  isInvalidDirectorCodeError,
  saveOrderDirectorDiscount,
  type DirectorOrderDiscount,
} from "@/lib/director-codes";
import { formatNairaFromMinor } from "@/types/api";
import { DirectorCodeInput } from "@/components/shared/DirectorCodeInput";
import type { ValidatedDirectorCode } from "@/types/director-codes";

interface TicketTierDto {
  id?: string;
  _id?: string;
  name: string;
  priceMinor: number;
  remaining?: number;
  capacity?: number;
}

interface EventDetailDto {
  id?: string;
  _id?: string;
  slug: string;
  title: string;
  venueName?: string;
  venue?: string;
  city?: string;
  startsAt?: string;
  ticketTypes?: TicketTierDto[];
  tiers?: TicketTierDto[];
}

interface CheckoutResponseDto {
  order?: {
    reference?: string;
    status?: string;
    directorDiscount?: DirectorOrderDiscount | null;
  };
  payment?: {
    authorizationUrl?: string;
  };
  reference?: string;
  orderReference?: string;
  authorizationUrl?: string;
  paymentUrl?: string;
  checkoutUrl?: string;
  paystackUrl?: string;
  status?: string;
  directorDiscount?: DirectorOrderDiscount | null;
  data?: {
    order?: {
      reference?: string;
      directorDiscount?: DirectorOrderDiscount | null;
    };
    payment?: {
      authorizationUrl?: string;
    };
    reference?: string;
    authorizationUrl?: string;
    paymentUrl?: string;
    status?: string;
    directorDiscount?: DirectorOrderDiscount | null;
  };
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `slt-${crypto.randomUUID()}`;
  }
  return `slt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const eventSlug = searchParams.get("event") || "";
  const initialTierId = searchParams.get("ticketTypeId") || searchParams.get("tierId") || "";
  const initialQty = Math.max(1, Number(searchParams.get("qty") || searchParams.get("quantity") || 1));
  const querySubtotalMinor = Math.max(0, Number(searchParams.get("subtotalMinor") || 0));

  const [event, setEvent] = useState<EventDetailDto | null>(null);
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [selectedTierId, setSelectedTierId] = useState(initialTierId);
  const [quantity, setQuantity] = useState(initialQty);

  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateIdempotencyKey()
  );
  const [validatedDirectorCode, setValidatedDirectorCode] =
    useState<ValidatedDirectorCode | null>(null);
  const [directorCodeResetKey, setDirectorCodeResetKey] = useState(0);
  const lastDirectorCodeRef = useRef<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    if (user?.fullName && !buyerName) setBuyerName(user.fullName);
    if (user?.email && !buyerEmail) setBuyerEmail(user.email);
  }, [user, buyerName, buyerEmail]);

  useEffect(() => {
    if (!eventSlug) {
      setLoadingEvent(false);
      return;
    }

    let active = true;
    setLoadingEvent(true);

    apiRequest<EventDetailDto | { event?: EventDetailDto }>(
      `/api/v1/events/${encodeURIComponent(eventSlug)}`,
      { skipAuth: true }
    )
      .then((res) => {
        if (!active) return;
        const detail =
          res && typeof res === "object" && "event" in res && res.event
            ? res.event
            : (res as EventDetailDto);

        setEvent(detail || null);

        const tiers = detail?.ticketTypes || detail?.tiers || [];
        if (tiers.length > 0 && !initialTierId) {
          const firstId = tiers[0].id || tiers[0]._id || "";
          setSelectedTierId(firstId);
        }
      })
      .catch(() => {
        if (active) setEvent(null);
      })
      .finally(() => {
        if (active) setLoadingEvent(false);
      });

    return () => {
      active = false;
    };
  }, [eventSlug, initialTierId]);

  const tiers = useMemo(
    () => event?.ticketTypes || event?.tiers || [],
    [event]
  );

  const activeTier = useMemo(
    () =>
      tiers.find((t) => (t.id || t._id) === selectedTierId) ||
      tiers[0] ||
      null,
    [tiers, selectedTierId]
  );

  const subtotalMinor = activeTier
    ? activeTier.priceMinor * quantity
    : querySubtotalMinor;

  const paidTicketCount = activeTier && activeTier.priceMinor > 0 ? quantity : 0;
  const fees = calculateServiceFee(subtotalMinor, paidTicketCount);
  const displayedTotalMinor =
    validatedDirectorCode?.finalTotalMinor ?? fees.totalMinor;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const eventId = event?.id || event?._id;
    const ticketTypeId = activeTier?.id || activeTier?._id;

    if (!eventId || !ticketTypeId) {
      setErrorMsg("Select a valid event and ticket tier before continuing.");
      return;
    }

    if (!buyerEmail.trim()) {
      setErrorMsg("Enter an email address so we can deliver your QR pass.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<CheckoutResponseDto>("/api/v1/checkout", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
        body: {
          eventId,
          items: [{ ticketTypeId, quantity }],
          buyer: {
            name: buyerName.trim() || user?.fullName || "Guest Attendee",
            email: buyerEmail.trim(),
            ...(user?.phone?.trim() ? { phone: user.phone.trim() } : {}),
          },
          ...(validatedDirectorCode
            ? { directorCode: validatedDirectorCode.code }
            : {}),
        },
      });

      const redirectUrl =
        res?.payment?.authorizationUrl ||
        res?.authorizationUrl ||
        res?.paymentUrl ||
        res?.checkoutUrl ||
        res?.paystackUrl ||
        res?.data?.payment?.authorizationUrl ||
        res?.data?.authorizationUrl ||
        res?.data?.paymentUrl;

      const reference =
        res?.order?.reference ||
        res?.reference ||
        res?.orderReference ||
        res?.data?.order?.reference ||
        res?.data?.reference ||
        "";

      const appliedDiscount = extractOrderDirectorDiscount(res);
      if (reference && appliedDiscount) {
        saveOrderDirectorDiscount(reference, appliedDiscount);
      }

      if (redirectUrl) {
        window.location.href = redirectUrl;
        return;
      }

      if (reference) {
        router.push(`/checkout/complete?reference=${encodeURIComponent(reference)}`);
        return;
      }

      router.push("/tickets");
    } catch (err) {
      if (isInvalidDirectorCodeError(err)) {
        lastDirectorCodeRef.current = null;
        setValidatedDirectorCode(null);
        setDirectorCodeResetKey((prev) => prev + 1);
        setIdempotencyKey(generateIdempotencyKey());
        setErrorMsg(
          getDirectorCodeErrorMessage(
            err,
            "That director code is no longer valid. Try another code or continue without one."
          )
        );
        return;
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Could not initialize Paystack checkout. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingEvent) {
    return (
      <div className="min-h-[75vh] bg-[#070707] text-white flex items-center justify-center gap-2 p-6">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <p className="font-mono text-xs text-white/70">Loading live ticket inventory...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-[75vh] bg-[#070707] text-white flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-mono text-sm text-white/70">
          Event details could not be loaded.
        </p>
        <Link
          href="/events"
          className="inline-flex items-center gap-2 rounded-xl bg-[#9ee04a] px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Browse Live Events</span>
        </Link>
      </div>
    );
  }

  const maxQty =
    typeof activeTier?.remaining === "number" && activeTier.remaining > 0
      ? Math.min(10, activeTier.remaining)
      : 10;

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="border-b border-white/10 pb-5 space-y-2">
          <Link
            href={`/events/${event.slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Event</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{event.title}</h1>
          <p className="inline-flex items-center gap-1.5 text-xs font-mono text-[#9ee04a]">
            <MapPin className="h-3.5 w-3.5" />
            <span>
              {event.venueName || event.venue || "Venue TBA"}
              {event.city ? ` • ${event.city}` : ""}
            </span>
          </p>
        </div>

        <form onSubmit={handleCheckout} className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Left: Ticket Selection & Attendee Details */}
          <div className="lg:col-span-3 space-y-5">
            {tiers.length > 0 && (
              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
                  <Ticket className="h-4 w-4" />
                  <span>Select Ticket Tier</span>
                </div>

                <div className="space-y-2.5">
                  {tiers.map((tier) => {
                    const tierId = tier.id || tier._id || tier.name;
                    const isSelected =
                      (activeTier?.id || activeTier?._id || activeTier?.name) === tierId;
                    const soldOut =
                      typeof tier.remaining === "number" && tier.remaining <= 0;

                    return (
                      <button
                        key={tierId}
                        type="button"
                        disabled={soldOut}
                        onClick={() => {
                          setSelectedTierId(tierId);
                          setQuantity(1);
                          setIdempotencyKey(generateIdempotencyKey());
                        }}
                        className={`w-full flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                          isSelected
                            ? "border-[#9ee04a] bg-[#9ee04a]/10"
                            : "border-white/10 bg-[#151515] hover:border-white/30"
                        } disabled:opacity-40`}
                      >
                        <div>
                          <p className="text-sm font-bold text-white">{tier.name}</p>
                          {typeof tier.remaining === "number" && (
                            <p className="text-[11px] font-mono text-white/50">
                              {soldOut ? "Sold Out" : `${tier.remaining} remaining`}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-sm font-extrabold text-[#9ee04a]">
                          {tier.priceMinor === 0
                            ? "FREE"
                            : formatNairaFromMinor(tier.priceMinor)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quantity Selector */}
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-xs font-mono text-white/70">Quantity</span>
                  <div className="inline-flex items-center gap-3 rounded-xl border border-white/15 bg-[#151515] px-3 py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setQuantity((q) => Math.max(1, q - 1));
                        setIdempotencyKey(generateIdempotencyKey());
                      }}
                      className="text-white/70 hover:text-[#9ee04a]"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center font-mono text-sm font-bold">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuantity((q) => Math.min(maxQty, q + 1));
                        setIdempotencyKey(generateIdempotencyKey());
                      }}
                      className="text-white/70 hover:text-[#9ee04a]"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Attendee Delivery Details */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
              <p className="text-xs font-mono font-bold uppercase text-[#9ee04a]">
                Ticket Delivery Details
              </p>

              <div>
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Attendee Full Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Full name for gate pass"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Email Address (QR Code &amp; Receipt Delivery)
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: Order Summary */}
          <div className="lg:col-span-2">
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4 sticky top-24">
              <h2 className="text-lg font-extrabold tracking-tight">Order Summary</h2>

              <DirectorCodeInput
                key={`checkout-director-code-${directorCodeResetKey}`}
                context="checkout"
                initialCode={validatedDirectorCode?.code}
                eventId={event.id || event._id}
                subtotalMinor={subtotalMinor}
                currency="NGN"
                disabled={submitting}
                onValidated={handleDirectorCodeValidated}
              />

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2.5 text-xs font-mono">
                <div className="flex justify-between border-b border-white/10 pb-2 text-white/75">
                  <span>Attendee</span>
                  <span className="text-white font-bold truncate max-w-[160px]">
                    {buyerName.trim() || user?.fullName || "Guest Attendee"}
                  </span>
                </div>

                {activeTier && (
                  <div className="flex justify-between border-b border-white/10 pb-2 text-white/75">
                    <span>
                      {activeTier.name} × {quantity}
                    </span>
                    <span className="text-white">
                      {formatNairaFromMinor(fees.subtotalMinor)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between border-b border-white/10 pb-2 text-white/75">
                  <span>Subtotal</span>
                  <span className="text-white">
                    {formatNairaFromMinor(fees.subtotalMinor)}
                  </span>
                </div>

                <div className="flex justify-between border-b border-white/10 pb-2 text-white/75">
                  <span>{fees.label}</span>
                  <span className="text-white">
                    {fees.serviceFeeMinor === 0
                      ? "₦0"
                      : formatNairaFromMinor(fees.serviceFeeMinor)}
                  </span>
                </div>

                <div className="flex justify-between pt-1 text-sm font-extrabold">
                  <span>Total Due</span>
                  <span className="text-[#9ee04a]">
                    {formatNairaFromMinor(displayedTotalMinor)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 py-3.5 text-xs font-mono font-extrabold uppercase tracking-wider text-black transition-colors"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Initializing Checkout...</span>
                  </>
                ) : displayedTotalMinor === 0 ? (
                  <span>Claim Free Pass</span>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Complete Order with Paystack</span>
                  </>
                )}
              </button>

              <p className="text-[11px] font-mono text-white/45 text-center leading-relaxed">
                Instant SLT1 cryptographic QR pass emailed upon confirmation.
              </p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
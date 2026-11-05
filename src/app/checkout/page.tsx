"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck, User, Mail, Phone, Loader2, CheckCircle2 } from "lucide-react";
import { checkoutDetailsSchema, CheckoutDetailsInput } from "@/lib/validators/checkout";
import { PriceSummary } from "@/components/checkout/PriceSummary";
import { ReservationTimer } from "@/components/checkout/ReservationTimer";
import { PaystackCheckout } from "@/components/checkout/PaystackCheckout";
import { Event } from "@/types";
import { useAuth } from "@/components/shared/AuthProvider";
import { MOCK_EVENTS } from "@/mocks/handlers";

interface ReservedOrder {
  reference: string;
  expiresAt: string;
  totalAmount: number;
  subtotal: number;
  serviceFee: number;
  items: Array<{ name: string; price: number; quantity: number }>;
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const eventId = searchParams.get("eventId");
  const itemsParam = searchParams.get("items");

  const [event, setEvent] = useState<Event | null>(null);
  const [step, setStep] = useState<"DETAILS" | "PAYMENT" | "CONFIRMING">("DETAILS");
  const [reservedOrder, setReservedOrder] = useState<ReservedOrder | null>(null);
  const [isReserving, setIsReserving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<CheckoutDetailsInput>({
    resolver: zodResolver(checkoutDetailsSchema),
    defaultValues: {
      fullName: user?.fullName || "",
      email: user?.email || "",
      phoneNumber: user?.phoneNumber || "",
    },
  });

  useEffect(() => {
    if (user) {
      form.setValue("email", user.email);
      if (user.phoneNumber) form.setValue("phoneNumber", user.phoneNumber);
      if (user.fullName) form.setValue("fullName", user.fullName);
    }
  }, [user, form]);

    useEffect(() => {
  if (!eventId || !itemsParam) return;

  fetch(`/api/v1/events`)
    .then((res) => {
      if (!res.ok) throw new Error("API route returned non-200");
      return res.json();
    })
    .then((res) => {
      const found = res.data?.find((e: Event) => e.id === eventId);
      if (found) {
        setEvent(found);
      } else {
        const fallback = MOCK_EVENTS.find((e) => e.id === eventId);
        if (fallback) setEvent(fallback);
      }
    })
    .catch(() => {
      const fallback = MOCK_EVENTS.find((e) => e.id === eventId);
      if (fallback) setEvent(fallback);
    });
}, [eventId, itemsParam]);

  useEffect(() => {
    if (!eventId || !itemsParam) return;

    fetch(`/api/v1/events`)
      .then((res) => res.json())
      .then((res) => {
        const found = res.data?.find((e: Event) => e.id === eventId);
        if (found) setEvent(found);
      });
  }, [eventId, itemsParam]);

  if (!eventId || !itemsParam || (event && !event.ticketTiers)) {
    return (
      <div className="py-12 text-center space-y-3">
        <p className="text-slate-600 text-sm">No valid event or tickets selected.</p>
        <button
          onClick={() => router.push("/")}
          className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
        >
          Return to Events
        </button>
      </div>
    );
  }

  // Parse items from query param (tierId:qty,tierId:qty)
  const parsedItems = itemsParam.split(",").map((str) => {
    const [tierId, qtyStr] = str.split(":");
    const qty = parseInt(qtyStr, 10);
    const tier = event?.ticketTiers.find((t) => t.id === tierId);
    return {
      tier,
      quantity: qty,
    };
  }).filter((item) => item.tier && item.quantity > 0);

  const cartItems = parsedItems.map((item) => ({
    tier: item.tier!,
    quantity: item.quantity,
  }));

  const subtotal = cartItems.reduce((acc, item) => acc + item.quantity * item.tier.price, 0);

  const handleReserve = async (data: CheckoutDetailsInput) => {
    setIsReserving(true);
    setErrorMsg(null);

    try {
      const payloadItems = cartItems.map((item) => ({
        tierId: item.tier.id,
        name: item.tier.name,
        price: item.tier.price,
        quantity: item.quantity,
      }));

      const res = await fetch("/api/v1/orders/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          items: payloadItems,
          attendeeName: data.fullName,
          attendeeEmail: data.email,
          attendeePhone: data.phoneNumber,
        }),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.message || "Failed to reserve tickets.");

      setReservedOrder(result.data);
      setStep("PAYMENT");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reservation failed.");
    } finally {
      setIsReserving(false);
    }
  };

  const handlePaymentSuccess = (reference: string) => {
    setStep("CONFIRMING");

    // Poll payment status
    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/v1/orders/${reference}/status`);
        const result = await res.json();

        if (result.data?.status === "CONFIRMED") {
          clearInterval(pollInterval);
          router.push(`/tickets?orderRef=${reference}`);
        }
      } catch {
        // Continue polling
      }
    }, 2000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-6">
      {/* Step Indicator */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 text-xs font-semibold text-slate-500">
        <span className={step === "DETAILS" ? "text-emerald-600 font-bold" : "text-slate-400"}>
          1. Attendee Details
        </span>
        <span>→</span>
        <span className={step === "PAYMENT" ? "text-emerald-600 font-bold" : "text-slate-400"}>
          2. Payment
        </span>
        <span>→</span>
        <span className={step === "CONFIRMING" ? "text-emerald-600 font-bold" : "text-slate-400"}>
          3. Digital Ticket
        </span>
      </div>

      {step === "CONFIRMING" ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
          <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900">Confirming Payment...</h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            We are verifying your transaction with Paystack. Your unique QR ticket will be issued automatically in a moment.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8 items-start">
          {/* Main Form Area */}
          <div className="md:col-span-3 space-y-6">
            {reservedOrder && (
              <ReservationTimer
                expiresAt={reservedOrder.expiresAt}
                onExpire={() => setStep("DETAILS")}
              />
            )}

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {step === "DETAILS" ? (
              <form onSubmit={form.handleSubmit(handleReserve)} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <User className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">Attendee Information</h3>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="e.g. Alex Johnson"
                      {...form.register("fullName")}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  {form.formState.errors.fullName && (
                    <p className="text-xs text-red-600">{form.formState.errors.fullName.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      placeholder="e.g. alex@example.com"
                      {...form.register("email")}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  {form.formState.errors.email && (
                    <p className="text-xs text-red-600">{form.formState.errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Phone Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="tel"
                      placeholder="e.g. +2348012345678"
                      {...form.register("phoneNumber")}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  {form.formState.errors.phoneNumber && (
                    <p className="text-xs text-red-600">{form.formState.errors.phoneNumber.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isReserving}
                  className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-sm transition-colors disabled:opacity-50 mt-4"
                >
                  {isReserving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Reserve & Proceed to Payment</span>
                  )}
                </button>
              </form>
            ) : (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6 shadow-sm">
                <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 p-3 rounded-xl text-xs font-semibold">
                  <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                  <span>Tickets reserved for {form.getValues("fullName")}. Proceed with payment below.</span>
                </div>

                {reservedOrder && (
                  <PaystackCheckout
                    email={form.getValues("email")}
                    amountInKobo={reservedOrder.totalAmount * 100}
                    reference={reservedOrder.reference}
                    onSuccess={handlePaymentSuccess}
                    onClose={() => setStep("DETAILS")}
                  />
                )}
              </div>
            )}
          </div>

          {/* Right Summary Area */}
          <div className="md:col-span-2 space-y-4">
            <PriceSummary
              items={cartItems}
              subtotal={subtotal}
              serviceFee={reservedOrder?.serviceFee ?? 0}
              totalAmount={reservedOrder?.totalAmount ?? subtotal}
            />

            <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-white p-3 rounded-xl border border-slate-200">
              <ShieldCheck className="h-4 w-4 text-emerald-600 flex-shrink-0" />
              <span>Payments secured by Paystack. Card details are never stored on Slotty.</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Loading checkout...</div>}>
      <CheckoutContent />
    </Suspense>
  );
}
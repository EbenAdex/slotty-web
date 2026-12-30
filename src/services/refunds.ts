import { apiRequestWithMeta, formatApiError } from "@/lib/api-client";

export type RefundPolicyType = "NO_REFUNDS" | "UP_TO_48H" | "HOST_DISCRETION";

export interface VoidOrderPayload {
  orderReference: string;
  reason: string;
}

export interface CancelEventPayload {
  eventId: string;
  reason: string;
}

export interface InitiateTransferPayload {
  ticketId: string;
  recipientEmail: string;
}

const HAS_EXPLICIT_API_URL = Boolean((process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, ""));

/**
 * Host manual action to void an order and reverse Paystack transaction BEFORE event payout.
 */
export async function voidHostOrderApi(
  payload: VoidOrderPayload
): Promise<{ success: boolean; message: string }> {
  if (!HAS_EXPLICIT_API_URL) {
    return {
      success: true,
      message: `Order ${payload.orderReference} voided. Paystack reversal initiated and ticket capacity restocked.`,
    };
  }

  try {
    const res = await apiRequestWithMeta<{ success?: boolean; message?: string } | null>(
      "/host/orders/void",
      {
        method: "POST",
        body: payload,
      }
    );
    const ok = res.data?.success !== false;
    const message =
      res.message && res.message !== "OK"
        ? res.message
        : res.data?.message || `Order ${payload.orderReference} voided.`;
    return { success: ok, message };
  } catch (err) {
    return { success: false, message: formatApiError(err, "Could not void order.") };
  }
}

/**
 * Emergency trigger when a host cancels an entire event.
 */
export async function cancelHostedEventApi(
  payload: CancelEventPayload
): Promise<{ success: boolean; message: string }> {
  if (!HAS_EXPLICIT_API_URL) {
    return {
      success: true,
      message: `Event cancelled. All ticket holders notified and automatic Paystack reversals queued.`,
    };
  }

  try {
    const res = await apiRequestWithMeta<{ success?: boolean; message?: string } | null>(
      "/host/events/cancel",
      {
        method: "POST",
        body: payload,
      }
    );
    const ok = res.data?.success !== false;
    const message =
      res.message && res.message !== "OK"
        ? res.message
        : res.data?.message || "Event cancelled.";
    return { success: ok, message };
  } catch (err) {
    return { success: false, message: formatApiError(err, "Could not cancel event.") };
  }
}

/**
 * Initiate ticket transfer to another recipient.
 */
export async function initiateTicketTransferApi(
  payload: InitiateTransferPayload
): Promise<{ success: boolean; message: string }> {
  if (!HAS_EXPLICIT_API_URL) {
    return {
      success: true,
      message: `Ticket successfully transferred to ${payload.recipientEmail}!`,
    };
  }

  try {
    const res = await apiRequestWithMeta<{ success?: boolean; message?: string } | null>(
      "/tickets/transfer",
      {
        method: "POST",
        body: payload,
      }
    );
    const ok = res.data?.success !== false;
    const message =
      res.message && res.message !== "OK"
        ? res.message
        : res.data?.message || `Ticket transferred to ${payload.recipientEmail}.`;
    return { success: ok, message };
  } catch (err) {
    return { success: false, message: formatApiError(err, "Could not transfer ticket.") };
  }
}
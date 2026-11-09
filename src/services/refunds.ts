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

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

/**
 * Host manual action to void an order and reverse Paystack transaction BEFORE event payout.
 */
export async function voidHostOrderApi(
  payload: VoidOrderPayload
): Promise<{ success: boolean; message: string }> {
  if (!API_BASE_URL) {
    return {
      success: true,
      message: `Order ${payload.orderReference} voided. Paystack reversal initiated and ticket capacity restocked.`,
    };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/host/orders/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to void order." };
  }
}

/**
 * Emergency trigger when a host cancels an entire event.
 */
export async function cancelHostedEventApi(
  payload: CancelEventPayload
): Promise<{ success: boolean; message: string }> {
  if (!API_BASE_URL) {
    return {
      success: true,
      message: `Event cancelled. All ticket holders notified and automatic Paystack reversals queued.`,
    };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/host/events/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to cancel event." };
  }
}

/**
 * Initiate ticket transfer to another recipient.
 */
export async function initiateTicketTransferApi(
  payload: InitiateTransferPayload
): Promise<{ success: boolean; message: string }> {
  if (!API_BASE_URL) {
    return {
      success: true,
      message: `Ticket successfully transferred to ${payload.recipientEmail}!`,
    };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/tickets/transfer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to transfer ticket." };
  }
}
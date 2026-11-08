export interface PaystackWebhookLog {
  id: string;
  event: "charge.success" | "transfer.success" | "transfer.failed" | "refund.processed";
  reference: string;
  amount: number;
  payload: Record<string, any>;
  receivedAt: string;
  status: "PROCESSED" | "FAILED";
}

export interface HostWebhookEndpoint {
  id: string;
  url: string;
  secret: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
}

const INITIAL_WEBHOOK_LOGS: PaystackWebhookLog[] = [
  {
    id: "wh-log-01",
    event: "charge.success",
    reference: "SLT-8X2A9P",
    amount: 35000,
    payload: { customer: { email: "user@slotty.africa" }, channel: "card", gateway_response: "Successful" },
    receivedAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    status: "PROCESSED",
  },
  {
    id: "wh-log-02",
    event: "transfer.success",
    reference: "SLT-PAY-882190",
    amount: 34327400,
    payload: { recipient: { name: "SLOTTY AFRICA LIVE EVENTS LTD" }, status: "success" },
    receivedAt: new Date(Date.now() - 86400000).toISOString(),
    status: "PROCESSED",
  },
];

const INITIAL_HOST_ENDPOINTS: HostWebhookEndpoint[] = [
  {
    id: "ep-01",
    url: "https://api.slottylive.com/webhooks/tickets",
    secret: "whsec_slotty_live_89a2bc91",
    events: ["ticket.purchased", "checkin.verified"],
    isActive: true,
    createdAt: "2026-01-20T00:00:00Z",
  },
];

declare global {
  var __SLOTTY_WEBHOOK_LOGS__: PaystackWebhookLog[] | undefined;
  var __SLOTTY_HOST_ENDPOINTS__: HostWebhookEndpoint[] | undefined;
}

if (!globalThis.__SLOTTY_WEBHOOK_LOGS__) {
  globalThis.__SLOTTY_WEBHOOK_LOGS__ = INITIAL_WEBHOOK_LOGS;
}
if (!globalThis.__SLOTTY_HOST_ENDPOINTS__) {
  globalThis.__SLOTTY_HOST_ENDPOINTS__ = INITIAL_HOST_ENDPOINTS;
}

export const MOCK_WEBHOOK_LOGS = globalThis.__SLOTTY_WEBHOOK_LOGS__;
export const MOCK_HOST_ENDPOINTS = globalThis.__SLOTTY_HOST_ENDPOINTS__;
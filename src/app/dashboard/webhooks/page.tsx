"use client";

import { useEffect, useState } from "react";
import { Webhook, Loader2 } from "lucide-react";
import { WebhookNotificationManager } from "@/components/notifications/WebhookNotificationManager";
import { PaystackWebhookLog, HostWebhookEndpoint } from "@/lib/webhooksStore";

interface WebhookData {
  logs: PaystackWebhookLog[];
  endpoints: HostWebhookEndpoint[];
}

export default function WebhooksPage() {
  const [data, setData] = useState<WebhookData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/v1/webhooks/paystack").then((r) => r.json()),
    ])
      .then(([logsRes]) => {
        setData({
          logs: logsRes.success ? logsRes.data : [],
          endpoints: [
            {
              id: "ep-01",
              url: "https://api.slottylive.com/webhooks/tickets",
              secret: "whsec_slotty_live_89a2bc91",
              events: ["ticket.purchased", "checkin.verified"],
              isActive: true,
              createdAt: "2026-01-20T00:00:00Z",
            },
          ],
        });
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading webhook listeners & notification logs...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-6 pb-12">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Webhook className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Real-Time Webhooks & Push Notifications
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Configure Paystack payment automation handlers, Web Push browser alerts, and custom developer endpoints.
        </p>
      </div>

      <WebhookNotificationManager initialLogs={data?.logs || []} initialEndpoints={data?.endpoints || []} />
    </div>
  );
}
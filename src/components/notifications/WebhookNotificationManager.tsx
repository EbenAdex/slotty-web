"use client";

import { useState, useEffect } from "react";
import { Webhook, Bell, Play, CheckCircle2, XCircle, Plus, ShieldCheck, RefreshCw, Loader2, Copy } from "lucide-react";
import { PaystackWebhookLog, HostWebhookEndpoint } from "@/lib/webhooksStore";
import { formatCurrency, formatDate } from "@/lib/utils";

interface WebhookNotificationManagerProps {
  initialLogs: PaystackWebhookLog[];
  initialEndpoints: HostWebhookEndpoint[];
}

export function WebhookNotificationManager({ initialLogs, initialEndpoints }: WebhookNotificationManagerProps) {
  const [logs, setLogs] = useState<PaystackWebhookLog[]>(initialLogs);
  const [endpoints, setEndpoints] = useState<HostWebhookEndpoint[]>(initialEndpoints);
  const [pushStatus, setPushStatus] = useState<"granted" | "denied" | "default">("default");
  const [isSimulating, setIsSimulating] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushStatus(Notification.permission);
    }
  }, []);

  const requestPushPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setPushStatus(perm);

    if (perm === "granted") {
      new Notification("Slotty Africa", {
        body: "Real-time ticket & gate notifications enabled for this browser!",
        icon: "/favicon.ico",
      });
    }
  };

  const handleSimulateWebhook = async () => {
    setIsSimulating(true);
    setFeedback(null);

    const simulatedPayload = {
      event: "charge.success",
      data: {
        reference: "SLT-TEST-" + Math.floor(100000 + Math.random() * 900000),
        amount: 2500000, // ₦25,000 in kobo
        customer: { email: "attendee@slotty.africa" },
        paid_at: new Date().toISOString(),
      },
    };

    try {
      const res = await fetch("/api/v1/webhooks/paystack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(simulatedPayload),
      });

      const data = await res.json();
      if (data.success) {
        setFeedback("Simulated Paystack 'charge.success' webhook delivered & processed!");
        // Refresh webhook logs
        const refreshed = await fetch("/api/v1/webhooks/paystack").then((r) => r.json());
        if (refreshed.success) setLogs(refreshed.data);
      }
    } finally {
      setIsSimulating(false);
    }
  };

  const handleAddEndpoint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) return;

    const newEp: HostWebhookEndpoint = {
      id: "ep-" + Math.random().toString(36).substring(2, 7),
      url: newUrl.trim(),
      secret: "whsec_slotty_" + Math.random().toString(36).substring(2, 10),
      events: ["ticket.purchased", "checkin.verified"],
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    setEndpoints((prev) => [newEp, ...prev]);
    setNewUrl("");
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-8">
      {/* Push Notifications Status Card */}
      <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-emerald-400" />
            <h2 className="font-extrabold text-base tracking-tight">Web Push Browser Notifications</h2>
          </div>
          <p className="text-xs text-slate-400">
            Receive instant desktop and mobile alerts when tickets are sold or gate staff check in attendees.
          </p>
        </div>

        <button
          onClick={requestPushPermission}
          disabled={pushStatus === "granted"}
          className={`inline-flex items-center justify-center gap-2 font-bold py-3 px-5 rounded-xl text-xs transition-colors shadow-lg ${
            pushStatus === "granted"
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-default"
              : "bg-emerald-600 hover:bg-emerald-500 text-white"
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>{pushStatus === "granted" ? "Notifications Enabled" : "Enable Push Alerts"}</span>
        </button>
      </div>

      {/* Simulated Paystack Webhook Tester */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Webhook className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 className="font-bold text-slate-900 text-base">Paystack Automated Webhook Engine</h3>
              <p className="text-xs text-slate-500">
                Listens for payment completions and dispatches instant ticket validation hooks.
              </p>
            </div>
          </div>

          <button
            onClick={handleSimulateWebhook}
            disabled={isSimulating}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
          >
            {isSimulating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 text-emerald-400" />}
            <span>Simulate Paystack Event</span>
          </button>
        </div>

        {feedback && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Host Webhook Endpoints */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-0">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Developer Webhook Endpoints ({endpoints.length})</h3>
            <p className="text-xs text-slate-500">Send real-time event payloads to Zapier, CRM, or custom servers.</p>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 rounded-xl border border-emerald-200 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Endpoint</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {endpoints.map((ep) => (
            <div key={ep.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900">{ep.url}</span>
                  <span className="bg-emerald-100 text-emerald-800 font-bold text-[10px] px-2 py-0.5 rounded-full">
                    ACTIVE
                  </span>
                </div>
                <p className="text-slate-500 font-mono text-[11px]">Signing Secret: {ep.secret}</p>
              </div>

              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                <span>Triggers: {ep.events.join(", ")}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Received Webhook Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-bold text-slate-900 text-base">Paystack Event Delivery Logs ({logs.length})</h3>
        </div>

        <div className="divide-y divide-slate-100">
          {logs.map((log) => (
            <div key={log.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900">{log.event}</span>
                  <span className="bg-slate-100 text-slate-700 font-bold font-mono text-[10px] px-2 py-0.5 rounded-md">
                    {log.reference}
                  </span>
                </div>
                <p className="text-slate-500 text-[11px]">Received {formatDate(log.receivedAt)}</p>
              </div>

              <div className="text-right">
                <span className="font-bold text-emerald-600 text-xs">{formatCurrency(log.amount)}</span>
                <span className="block text-[10px] text-emerald-700 font-bold uppercase">{log.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Endpoint Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <Webhook className="h-5 w-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">Add Webhook Endpoint</h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                ×
              </button>
            </div>

            <form onSubmit={handleAddEndpoint} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Endpoint Destination URL</label>
                <input
                  type="url"
                  placeholder="https://yourdomain.com/webhooks/slotty"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={!newUrl.trim()}
                className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50"
              >
                <span>Save Webhook Endpoint</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
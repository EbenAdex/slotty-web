"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Settings,
  Receipt,
  Download,
  ShieldCheck,
  X,
  Building2,
  UserPlus,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import { apiRequest } from "@/lib/api-client";
import { OrderResponseDto, formatNairaFromMinor } from "@/types/api";
import { RefundRequestModal } from "@/components/orders/RefundRequestModal";

export default function ProfilePage() {
  const { user, isLoading } = useAuth();
  const [orders, setOrders] = useState<OrderResponseDto[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderResponseDto | null>(null);
  const [exported, setExported] = useState(false);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    setLoadingOrders(true);
    apiRequest<OrderResponseDto[]>("/api/v1/orders")
      .then((list) => setOrders(Array.isArray(list) ? list : []))
      .catch(() => setOrders([]))
      .finally(() => setLoadingOrders(false));
  }, [user]);

  const displayName = user?.fullName || "Guest User";
  const displayIdentifier = user?.email || user?.phone || "Not signed in";

  const handleNdpaExport = async () => {
    try {
      const serverData = user ? await apiRequest<unknown>("/api/v1/privacy/export") : null;
      const payload = serverData || {
        controller: "Slotty Africa Limited",
        compliance: "NDPA 2023",
        preferredName: displayName,
        companyName: user?.companyName || null,
        exportedAt: new Date().toISOString(),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "slotty-ndpa-personal-data.json";
      a.click();
      URL.revokeObjectURL(url);
      setExported(true);
    } catch {
      setExported(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Profile Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono uppercase text-emerald-700 font-bold">
                {user ? "Verified Slotty Account" : "Guest Session"}
              </span>
              {user?.companyName && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900 text-[#9ee04a] text-[11px] font-mono font-bold">
                  <Building2 className="h-3 w-3" />
                  <span>{user.companyName}</span>
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {isLoading ? "Loading profile..." : displayName}
            </h1>

            <p className="text-xs font-mono text-slate-500">
              {displayIdentifier} • NDPA 2023 Protected Profile
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!user && !isLoading && (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-bold uppercase transition-colors"
              >
                <UserPlus className="h-4 w-4" />
                <span>Sign Up / Sign In</span>
              </Link>
            )}

            {user && (
              <button
                type="button"
                onClick={handleNdpaExport}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-mono font-bold text-slate-900"
              >
                <Download className="h-4 w-4 text-emerald-600" />
                <span>{exported ? "NDPA Archive Downloaded" : "Export NDPA Data"}</span>
              </button>
            )}

            <Link
              href="/settings"
              aria-label="Edit Profile & Settings"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-mono font-bold uppercase transition-colors"
            >
              <Settings className="h-4 w-4" />
              <span>Edit Details / Settings</span>
            </Link>
          </div>
        </div>

        {/* Live Order History */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-slate-900">
              Order History &amp; Digital Receipts
            </h2>
            {user && (
              <div className="rounded-xl bg-slate-900">
                <RefundRequestModal />
              </div>
            )}
          </div>

          {!user ? (
            <p className="text-xs text-slate-600">
              Sign in to view your live ticket orders and official payment receipts.
            </p>
          ) : loadingOrders ? (
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500 py-4">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading your orders...</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-center justify-between">
              <span>No ticket orders found on your account yet.</span>
              <Link href="/events" className="font-mono font-bold text-emerald-700 hover:underline">
                Browse Events →
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.reference}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-mono font-bold text-emerald-700">
                        ORDER #{order.reference}
                      </p>
                      <span className="px-2 py-0.5 rounded bg-slate-200 text-[10px] font-mono font-bold text-slate-800">
                        {order.status}
                      </span>
                    </div>
                    <p className="text-base font-bold text-slate-900">
                      {order.eventTitle || "Slotty Event Ticket Order"}
                    </p>
                    <p className="text-xs text-slate-600">
                      {order.ticketCount} ticket(s) • Total: {formatNairaFromMinor(order.totalMinor)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-mono font-bold uppercase"
                  >
                    <Receipt className="h-4 w-4 text-[#9ee04a]" />
                    <span>View Receipt</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Itemized Payment Receipt Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 relative shadow-xl">
            <button
              type="button"
              aria-label="Close"
              onClick={() => setSelectedOrder(null)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-slate-200 pb-3">
              <p className="text-[11px] font-mono uppercase text-slate-500">Official Payment Receipt</p>
              <h2 className="text-lg font-black text-emerald-600">Slotty Africa Limited</h2>
              <p className="text-[10px] text-slate-600 mt-0.5">
                This digital receipt serves as proof of ticket ownership and gate entry authorization.
              </p>
            </div>

            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-slate-500">Ticket Holder:</span>
                <span className="font-bold">{selectedOrder.buyerName || displayName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Order Reference:</span>
                <span className="font-bold">{selectedOrder.reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal:</span>
                <span>{formatNairaFromMinor(selectedOrder.subtotalMinor)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Platform Fee:</span>
                <span>{formatNairaFromMinor(selectedOrder.feeMinor)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="text-slate-700 font-bold">Total Paid:</span>
                <span className="font-bold text-emerald-700">
                  {formatNairaFromMinor(selectedOrder.totalMinor)}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center gap-2 text-[11px] font-mono text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Verified 256-Bit SSL Transaction</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
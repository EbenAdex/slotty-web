"use client";

import { useEffect, useState } from "react";
import { User, ShoppingBag, ShieldCheck, FileText, Loader2 } from "lucide-react";
import { OrderReceiptModal, OrderItem } from "@/components/profile/OrderReceiptModal";
import { NDPAPrivacySettings } from "@/components/profile/NDPAPrivacySettings";
import { formatCurrency, formatDate } from "@/lib/utils";

interface UserProfileData {
  profile: {
    id: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    joinedAt: string;
    ndpaConsent: {
      marketingConsent: boolean;
      analyticsConsent: boolean;
      lastUpdated: string;
    };
  };
  orders: OrderItem[];
}

export default function ProfilePage() {
  const [data, setData] = useState<UserProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"ORDERS" | "DETAILS" | "PRIVACY">("ORDERS");
  const [selectedOrderForReceipt, setSelectedOrderForReceipt] = useState<OrderItem | null>(null);

  useEffect(() => {
    fetch("/api/v1/user/profile")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setData(res.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading user profile & order records...</p>
      </div>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-xs text-rose-600">Failed to load user profile.</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-6 pb-12">
      {/* Header Profile Summary Card */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-emerald-100 text-emerald-700 font-extrabold text-xl flex items-center justify-center border border-emerald-200">
            {data.profile.fullName.charAt(0)}
          </div>
          <div className="space-y-0.5">
            <h1 className="text-xl font-extrabold text-slate-900">{data.profile.fullName}</h1>
            <p className="text-xs text-slate-500">{data.profile.email} • {data.profile.phoneNumber}</p>
            <span className="inline-block bg-slate-100 text-slate-600 font-semibold text-[10px] px-2.5 py-0.5 rounded-full mt-1">
              Member since {formatDate(data.profile.joinedAt)}
            </span>
          </div>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-2xl text-xs font-semibold text-slate-600 self-stretch sm:self-auto justify-around">
          <button
            onClick={() => setActiveTab("ORDERS")}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === "ORDERS" ? "bg-white text-slate-900 shadow-sm font-bold" : "hover:text-slate-900"
            }`}
          >
            My Orders ({data.orders.length})
          </button>
          <button
            onClick={() => setActiveTab("PRIVACY")}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === "PRIVACY" ? "bg-white text-slate-900 shadow-sm font-bold" : "hover:text-slate-900"
            }`}
          >
            NDPA Privacy
          </button>
        </div>
      </div>

      {/* Orders Tab */}
      {activeTab === "ORDERS" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-base">Purchase History & Receipts</h3>
            <p className="text-xs text-slate-500">
              View itemized transaction receipts and downloaded ticket order references.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {data.orders.map((order) => (
              <div key={order.orderReference} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">{order.orderReference}</span>
                    <span className="bg-emerald-50 text-emerald-700 font-bold text-[10px] px-2 py-0.5 rounded-md">
                      {order.tierName}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">{order.eventTitle}</h4>
                  <p className="text-xs text-slate-500">{formatDate(order.purchasedAt)} • {order.venue}</p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  {/* Inside src/app/profile/page.tsx line 118 */}
<div className="text-right">
  <p className="font-extrabold text-slate-900 text-sm">{formatCurrency(order.totalPrice)}</p>
  <p className="text-[10px] text-slate-400">incl. 0.5% + ₦50 fee</p>
</div>

                  <button
                    onClick={() => setSelectedOrderForReceipt(order)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 rounded-xl border border-emerald-200 transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>View Receipt</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NDPA Privacy Tab */}
      {activeTab === "PRIVACY" && (
        <NDPAPrivacySettings initialConsent={data.profile.ndpaConsent} />
      )}

      {/* Receipt Modal */}
      <OrderReceiptModal
        order={selectedOrderForReceipt}
        onClose={() => setSelectedOrderForReceipt(null)}
      />
    </div>
  );
}
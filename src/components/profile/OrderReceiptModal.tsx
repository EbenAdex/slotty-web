"use client";

import { X, Download, ShieldCheck, Ticket, Printer } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

export interface OrderItem {
  orderReference: string;
  eventId: string;
  eventTitle: string;
  tierName: string;
  unitPrice: number;
  platformFee: number;
  totalPrice: number;
  purchasedAt: string;
  ticketId: string;
  venue: string;
  startDate: string;
}

interface OrderReceiptModalProps {
  order: OrderItem | null;
  onClose: () => void;
}

export function OrderReceiptModal({ order, onClose }: OrderReceiptModalProps) {
  if (!order) return null;

  const handleDownloadFile = () => {
    const content = `
==================================================
             SLOTTY AFRICA LIMITED
       CAC Registered Platform • Nigeria
            VAT Reg: 10489234-001
==================================================
OFFICIAL PAYMENT RECEIPT
Order Reference: ${order.orderReference}
Date Issued: ${formatDate(order.purchasedAt)}
Payment Status: PAID (Paystack)

EVENT DETAILS:
Event Title: ${order.eventTitle}
Ticket Tier: ${order.tierName}
Ticket ID: ${order.ticketId}
Venue: ${order.venue}
Event Date: ${formatDate(order.startDate)}

PRICE BREAKDOWN:
Ticket Base Price: ${formatCurrency(order.unitPrice)}
Platform Fee (0.5% + ₦50): ${formatCurrency(order.platformFee)}
--------------------------------------------------
TOTAL PAID: ${formatCurrency(order.totalPrice)}
==================================================
NDPA Compliant Transaction
Slotty Africa Limited • All rights reserved
==================================================
    `.trim();

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Slotty-Receipt-${order.orderReference}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 p-6 sm:p-8 space-y-6">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 print:hidden">
          <div className="flex items-center gap-2">
            <Ticket className="h-5 w-5 text-emerald-600" />
            <h3 className="font-extrabold text-slate-900 text-base">Official Payment Receipt</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Receipt Body */}
        <div className="space-y-6 text-slate-900" id="receipt-print-area">
          <div className="flex justify-between items-start border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-black text-emerald-600">Slotty Africa Limited</h2>
              <p className="text-[11px] text-slate-500">CAC Registered Platform • Nigeria</p>
              <p className="text-[10px] text-slate-400 mt-0.5">VAT Reg: 10489234-001</p>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Receipt Ref</span>
              <strong className="text-xs font-mono text-slate-800">{order.orderReference}</strong>
            </div>
          </div>

          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Event Name:</span>
              <strong className="text-slate-900 text-right">{order.eventTitle}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pass Type:</span>
              <strong className="text-emerald-700">{order.tierName}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date Issued:</span>
              <span className="text-slate-700">{formatDate(order.purchasedAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment Status:</span>
              <span className="bg-emerald-100 text-emerald-800 font-bold text-[10px] px-2 py-0.5 rounded-md">
                PAID (Paystack)
              </span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <h4 className="font-bold text-slate-800 text-xs border-b border-slate-100 pb-1.5">
              Price Breakdown
            </h4>

            <div className="flex justify-between py-1 text-slate-600">
              <span>{order.tierName} Ticket × 1</span>
              <span>{formatCurrency(order.unitPrice)}</span>
            </div>

            <div className="flex justify-between py-1 text-slate-600">
              <span>Slotty Service Fee (0.5% + ₦50)</span>
              <span>{formatCurrency(order.platformFee)}</span>
            </div>

            <div className="flex justify-between py-2 border-t-2 border-slate-900 font-bold text-sm text-slate-900 pt-3">
              <span>Total Paid</span>
              <span className="text-emerald-600">{formatCurrency(order.totalPrice)}</span>
            </div>
          </div>

          <div className="bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-200/60 text-[11px] text-emerald-900 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold block">NDPA Compliant Transaction</strong>
              <p className="text-[10px] text-slate-600 mt-0.5">
                This digital receipt serves as proof of ticket ownership under Slotty Africa Limited terms. Ticket barcodes are anti-passback protected.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-2 print:hidden">
          <button
            onClick={handleDownloadFile}
            className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-xs transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Download Receipt File</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-4 rounded-xl text-xs transition-colors"
          >
            <Printer className="h-4 w-4" />
            <span>Print PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
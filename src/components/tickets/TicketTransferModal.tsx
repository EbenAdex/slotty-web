"use client";

import { useState } from "react";
import { Send, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { initiateTicketTransferApi } from "@/services/refunds";

interface TicketTransferModalProps {
  ticketId: string;
  eventTitle: string;
  tierName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function TicketTransferModal({
  ticketId,
  eventTitle,
  tierName,
  isOpen,
  onClose,
  onSuccess,
}: TicketTransferModalProps) {
  const [recipientEmail, setRecipientEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recipientEmail !== confirmEmail) {
      setFeedback("Recipient email addresses do not match.");
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    try {
      const res = await initiateTicketTransferApi({
        ticketId,
        recipientEmail: recipientEmail.trim(),
      });

      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setFeedback(res.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Send className="h-5 w-5 text-emerald-600" />
            <h3 className="font-bold text-slate-900 text-base">Transfer Ticket Ownership</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 font-bold text-lg">
            ×
          </button>
        </div>

        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-900">{eventTitle}</p>
          <p className="text-slate-500">Tier: {tierName} • ID: {ticketId}</p>
        </div>

        {feedback && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <form onSubmit={handleTransfer} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700">Recipient Email Address</label>
            <input
              type="email"
              placeholder="friend@example.com"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700">Confirm Recipient Email</label>
            <input
              type="email"
              placeholder="Confirm friend@example.com"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs"
              required
            />
          </div>

          <p className="text-[11px] text-slate-400">
            Note: Once transferred, your access QR code for this ticket will be revoked and re-issued to the recipient.
          </p>

          <button
            type="submit"
            disabled={isSubmitting || !recipientEmail.trim()}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Confirm Ticket Transfer</span>}
          </button>
        </form>
      </div>
    </div>
  );
}
import { ShieldCheck, Zap, Lock } from "lucide-react";

export function TrustNotes() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-6 border-y border-slate-200 bg-white px-4 rounded-xl shadow-sm">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Secure Payments</h4>
          <p className="text-xs text-slate-500">Bank-level card & transfer processing via Paystack.</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600">
          <Zap className="h-5 w-5" />
        </div>
        <div>
          <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Instant QR Delivery</h4>
          <p className="text-xs text-slate-500">Digital tickets delivered straight to your email & wallet.</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600">
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Guaranteed Capacity</h4>
          <p className="text-xs text-slate-500">Strict ticket caps enforce no overselling, ever.</p>
        </div>
      </div>
    </div>
  );
}
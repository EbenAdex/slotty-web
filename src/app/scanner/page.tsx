import { GateScanner } from "@/components/scanner/GateScanner";
export const dynamic = "force-dynamic";

export default function ScannerPage() {
  return (
    <div className="space-y-6 py-6 pb-12">
      <div className="text-center max-w-md mx-auto space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Staff Gate Check-In
        </h1>
        <p className="text-xs text-slate-600">
          Scan attendee digital QR passes or enter order references for instant validation.
        </p>
      </div>

      <GateScanner />
    </div>
  );
}
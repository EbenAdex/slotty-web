"use client";

import { useState, useRef, useEffect } from "react";
import { CheckCircle2, XCircle, AlertTriangle, QrCode, Search, Volume2, VolumeX, ShieldCheck, RefreshCw, Wifi, WifiOff, CloudUpload } from "lucide-react";
import { ExtendedDigitalTicket } from "@/lib/ticketsStore";
import {
  cacheTicketsLocally,
  getCachedTickets,
  getQueuedCheckins,
  queueOfflineCheckin,
  syncQueuedCheckins,
} from "@/lib/offlineScannerStore";

type ScanResultState = {
  type: "SUCCESS" | "DUPLICATE" | "INVALID" | "WRONG_EVENT" | "OFFLINE_QUEUED" | null;
  message: string;
  ticket?: ExtendedDigitalTicket;
  isOfflineMode?: boolean;
};

export function GateScanner() {
  const [inputCode, setInputCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [queuedCount, setQueuedCount] = useState(0);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResultState>({ type: null, message: "" });
  const [stats, setStats] = useState({ checkedIn: 1, total: 2 });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Initial cache sync and network listener setup
    cacheTicketsLocally();
    setQueuedCount(getQueuedCheckins().length);

    if (typeof window !== "undefined") {
      setIsOnline(navigator.onLine);

      const handleOnline = async () => {
        setIsOnline(true);
        setIsSyncingQueue(true);
        const { syncedCount } = await syncQueuedCheckins();
        setQueuedCount(getQueuedCheckins().length);
        setIsSyncingQueue(false);
        if (syncedCount > 0) {
          setScanResult({
            type: "SUCCESS",
            message: `ONLINE: Synced ${syncedCount} offline scan(s) to server!`,
          });
        }
      };

      const handleOffline = () => {
        setIsOnline(false);
      };

      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);

      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, [scanResult]);

  // Synthetic Audio Beeper using Web Audio API
  const playSound = (isSuccess: boolean) => {
    if (!audioEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (isSuccess) {
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1760, audioCtx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.2);
      } else {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, audioCtx.currentTime);
        osc.frequency.setValueAtTime(110, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.35);
      }
    } catch {
      // Browser autoplay policy fallback
    }
  };

  const handleManualSync = async () => {
    if (!isOnline || isSyncingQueue) return;
    setIsSyncingQueue(true);
    const { syncedCount } = await syncQueuedCheckins();
    setQueuedCount(getQueuedCheckins().length);
    setIsSyncingQueue(false);
    if (syncedCount > 0) {
      setScanResult({
        type: "SUCCESS",
        message: `Synced ${syncedCount} queued record(s) with cloud database.`,
      });
    }
  };

  const verifyCode = async (codeToVerify: string) => {
    if (!codeToVerify.trim() || isVerifying) return;
    setIsVerifying(true);
    const cleanCode = codeToVerify.trim();

    // OFFLINE MODE VERIFICATION
    if (!navigator.onLine) {
      const cached = getCachedTickets();
      const ticket = cached.find(
        (t) =>
          t.qrCodeData === cleanCode ||
          t.id.toLowerCase() === cleanCode.toLowerCase() ||
          t.orderReference.toLowerCase() === cleanCode.toLowerCase()
      );

      if (!ticket) {
        playSound(false);
        setScanResult({
          type: "INVALID",
          message: "OFFLINE: Ticket not found in local event manifest.",
          isOfflineMode: true,
        });
      } else if (ticket.status === "USED") {
        playSound(false);
        setScanResult({
          type: "DUPLICATE",
          message: `OFFLINE WARNING: ALREADY SCANNED at ${
            ticket.checkedInAt ? new Date(ticket.checkedInAt).toLocaleTimeString() : "earlier"
          }`,
          ticket,
          isOfflineMode: true,
        });
      } else {
        queueOfflineCheckin(cleanCode);
        setQueuedCount(getQueuedCheckins().length);
        playSound(true);
        setScanResult({
          type: "OFFLINE_QUEUED",
          message: "OFFLINE ENTRY GRANTED (Queued locally)",
          ticket,
          isOfflineMode: true,
        });
      }

      setIsVerifying(false);
      setInputCode("");
      return;
    }

    // ONLINE MODE VERIFICATION
    try {
      const res = await fetch("/api/v1/tickets/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleanCode }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        playSound(true);
        setScanResult({
          type: "SUCCESS",
          message: "ENTRY GRANTED",
          ticket: data.ticket,
        });
        if (data.stats) setStats(data.stats);
      } else if (data.code === "ALREADY_USED") {
        playSound(false);
        setScanResult({
          type: "DUPLICATE",
          message: data.message,
          ticket: data.ticket,
        });
      } else {
        playSound(false);
        setScanResult({
          type: "INVALID",
          message: data.message || "Invalid ticket pass.",
        });
      }
    } catch {
      // Fallback to offline queue if server request drops mid-scan
      queueOfflineCheckin(cleanCode);
      setQueuedCount(getQueuedCheckins().length);
      playSound(true);
      setScanResult({
        type: "OFFLINE_QUEUED",
        message: "NETWORK DROP: Check-in saved offline",
        isOfflineMode: true,
      });
    } finally {
      setIsVerifying(false);
      setInputCode("");
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyCode(inputCode);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Network Status & Queue Indicator Bar */}
      <div className="flex items-center justify-between bg-slate-100 p-3.5 rounded-2xl border border-slate-200 text-xs">
        <div className="flex items-center gap-2">
          {isOnline ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
              <Wifi className="h-3.5 w-3.5" />
              <span>Online Connected</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 bg-amber-100 px-3 py-1 rounded-full animate-pulse">
              <WifiOff className="h-3.5 w-3.5" />
              <span>Offline Standalone Mode</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {queuedCount > 0 && (
            <button
              onClick={handleManualSync}
              disabled={!isOnline || isSyncingQueue}
              className="inline-flex items-center gap-1.5 font-bold text-xs bg-slate-900 text-white px-3 py-1.5 rounded-xl hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {isSyncingQueue ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>Sync Queue ({queuedCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Gate Header & Tally */}
      <div className="bg-slate-900 text-white p-5 rounded-3xl shadow-xl flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="font-extrabold text-base tracking-tight">Gate Scanner Portal</h2>
          </div>
          <p className="text-xs text-slate-400">Detty December Wave: Lagos Live</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setAudioEnabled(!audioEnabled)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title={audioEnabled ? "Mute Gate Audio" : "Enable Gate Audio"}
          >
            {audioEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
          </button>

          <div className="text-right bg-slate-800/80 px-3.5 py-1.5 rounded-xl border border-slate-700/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Checked In</span>
            <span className="text-sm font-extrabold text-emerald-400">{stats.checkedIn} / {stats.total}</span>
          </div>
        </div>
      </div>

      {/* Code Input / Hardware Scanner Receiver */}
      <form onSubmit={handleFormSubmit} className="space-y-3">
        <div className="relative">
          <QrCode className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            placeholder="Scan QR barcode or enter order reference (e.g. SLT-8X2A9P)..."
            className="w-full pl-12 pr-28 py-3.5 bg-white rounded-2xl border-2 border-slate-200 text-sm font-mono focus:outline-none focus:border-emerald-600 shadow-sm"
          />
          <button
            type="submit"
            disabled={isVerifying || !inputCode.trim()}
            className="absolute right-2 top-1/2 -translate-y-1/2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors disabled:opacity-50 flex items-center gap-1.5"
          >
            {isVerifying ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            <span>Verify</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold">Quick Test Codes:</span>
          <button
            type="button"
            onClick={() => verifyCode("SLT-8X2A9P")}
            className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 rounded-lg text-slate-700 font-mono text-[11px] transition-colors"
          >
            SLT-8X2A9P (Valid VIP)
          </button>
          <button
            type="button"
            onClick={() => verifyCode("SLT-3M7K1Q")}
            className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 rounded-lg text-slate-700 font-mono text-[11px] transition-colors"
          >
            SLT-3M7K1Q (Valid Gen)
          </button>
        </div>
      </form>

      {/* Visual Gate Result Overlay */}
      {scanResult.type && (
        <div
          className={`p-6 rounded-3xl border-2 text-center space-y-4 shadow-lg transition-all animate-in zoom-in-95 duration-150 ${
            scanResult.type === "SUCCESS" || scanResult.type === "OFFLINE_QUEUED"
              ? "bg-emerald-50 border-emerald-500 text-emerald-900"
              : scanResult.type === "DUPLICATE"
              ? "bg-amber-50 border-amber-500 text-amber-900"
              : "bg-rose-50 border-rose-500 text-rose-900"
          }`}
        >
          <div className="flex justify-center">
            {(scanResult.type === "SUCCESS" || scanResult.type === "OFFLINE_QUEUED") && (
              <CheckCircle2 className="h-16 w-16 text-emerald-600" />
            )}
            {scanResult.type === "DUPLICATE" && <AlertTriangle className="h-16 w-16 text-amber-600" />}
            {scanResult.type === "INVALID" && <XCircle className="h-16 w-16 text-rose-600" />}
          </div>

          <div className="space-y-1">
            <h3 className="text-2xl font-black tracking-tight uppercase">{scanResult.message}</h3>
            {scanResult.isOfflineMode && (
              <span className="inline-block bg-amber-200 text-amber-900 font-bold text-[10px] px-2.5 py-0.5 rounded-full">
                Saved to Local Queue
              </span>
            )}
            {scanResult.ticket && (
              <p className="text-sm font-semibold opacity-90">
                {scanResult.ticket.attendeeName} •{" "}
                <span className="underline">{scanResult.ticket.tierName}</span>
              </p>
            )}
          </div>

          {scanResult.ticket && (
            <div className="bg-white/80 p-4 rounded-2xl text-xs space-y-1.5 text-left max-w-sm mx-auto border border-black/5 font-mono">
              <div className="flex justify-between">
                <span className="opacity-60">Order Ref:</span>
                <strong>{scanResult.ticket.orderReference}</strong>
              </div>
              <div className="flex justify-between">
                <span className="opacity-60">Pass Tier:</span>
                <strong>{scanResult.ticket.tierName}</strong>
              </div>
            </div>
          )}

          <button
            onClick={() => {
              setScanResult({ type: null, message: "" });
              inputRef.current?.focus();
            }}
            className="mt-2 bg-slate-900 text-white font-bold px-6 py-2.5 rounded-xl text-xs hover:bg-slate-800 transition-colors"
          >
            Ready for Next Ticket
          </button>
        </div>
      )}
    </div>
  );
}
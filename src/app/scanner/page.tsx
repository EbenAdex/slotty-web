"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Wifi,
  WifiOff,
  DownloadCloud,
  UploadCloud,
  QrCode,
  Loader2,
  Users,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  getGateAssignments,
  getCheckInStats,
  submitOnlineScan,
  fetchOfflineManifest,
  syncOfflineScans,
  sha256Hex,
  GateAssignmentDto,
  CheckInStatsDto,
  OfflineManifestEntryDto,
  OfflineScanRecord,
} from "@/lib/slotty-checkin";
import { getEffectiveTicketStatus } from "@/lib/event-expiry";

interface ScanBannerState {
  tone: "valid" | "warning" | "invalid";
  headline: string;
  detail: string;
  attendee?: string;
  tier?: string;
  timestamp: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

type BarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

export default function GateScannerPage() {
  const [assignments, setAssignments] = useState<GateAssignmentDto[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [stats, setStats] = useState<CheckInStatsDto | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const [manualInput, setManualInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [lastResult, setLastResult] = useState<ScanBannerState | null>(null);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraSupported, setCameraSupported] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastRawRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });

  // Offline manifest & queue state
  const [offlineMode, setOfflineMode] = useState(false);
  const [manifest, setManifest] = useState<OfflineManifestEntryDto[]>([]);
  const [manifestUpdatedAt, setManifestUpdatedAt] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<OfflineScanRecord[]>([]);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [downloadingManifest, setDownloadingManifest] = useState(false);

  // Track browser online/offline transitions
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!navigator.onLine) setOfflineMode(true);
    const onOffline = () => setOfflineMode(true);
    const onOnline = () => setOfflineMode(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  // Load gate assignments
  useEffect(() => {
    let active = true;
    setLoadingEvents(true);
    getGateAssignments()
      .then((list) => {
        if (!active) return;
        setAssignments(list);
        if (list.length > 0) {
          const firstId = list[0].eventId || list[0].event?.id || "";
          setSelectedEventId(firstId);
        }
      })
      .catch(() => {
        if (active) setAssignments([]);
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Restore cached offline manifest & pending scan queue when switching events
  useEffect(() => {
    if (!selectedEventId || typeof window === "undefined") return;
    try {
      const rawManifest = window.localStorage.getItem(
        `slotty_offline_manifest_${selectedEventId}`
      );
      if (rawManifest) {
        const parsed = JSON.parse(rawManifest) as {
          updatedAt?: string;
          entries?: OfflineManifestEntryDto[];
        };
        setManifest(parsed.entries || []);
        setManifestUpdatedAt(parsed.updatedAt || null);
      } else {
        setManifest([]);
        setManifestUpdatedAt(null);
      }

      const rawQueue = window.localStorage.getItem(
        `slotty_offline_scans_${selectedEventId}`
      );
      setOfflineQueue(rawQueue ? (JSON.parse(rawQueue) as OfflineScanRecord[]) : []);
    } catch {
      setManifest([]);
      setOfflineQueue([]);
    }
  }, [selectedEventId]);

  const refreshStats = useCallback(async () => {
    if (!selectedEventId || offlineMode) return;
    setLoadingStats(true);
    try {
      const res = await getCheckInStats(selectedEventId);
      setStats(res);
    } catch {
      // Ignore stats failure when offline
    } finally {
      setLoadingStats(false);
    }
  }, [selectedEventId, offlineMode]);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  const persistOfflineQueue = useCallback(
    (nextQueue: OfflineScanRecord[]) => {
      setOfflineQueue(nextQueue);
      if (selectedEventId && typeof window !== "undefined") {
        window.localStorage.setItem(
          `slotty_offline_scans_${selectedEventId}`,
          JSON.stringify(nextQueue)
        );
      }
    },
    [selectedEventId]
  );

  const handleDownloadManifest = async () => {
    if (!selectedEventId) return;
    setDownloadingManifest(true);
    try {
      const entries = await fetchOfflineManifest(selectedEventId);
      const now = new Date().toISOString();
      setManifest(entries);
      setManifestUpdatedAt(now);
      window.localStorage.setItem(
        `slotty_offline_manifest_${selectedEventId}`,
        JSON.stringify({ updatedAt: now, entries })
      );
      setLastResult({
        tone: "valid",
        headline: "OFFLINE MANIFEST CACHED",
        detail: `${entries.length} passes stored locally for offline gate verification.`,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      setLastResult({
        tone: "invalid",
        headline: "MANIFEST DOWNLOAD FAILED",
        detail:
          err instanceof ApiError
            ? err.message
            : "Could not download offline manifest.",
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setDownloadingManifest(false);
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (!selectedEventId || offlineQueue.length === 0) return;
    setSyncingOffline(true);
    try {
      const payload = offlineQueue.map((item) => ({
        qrPayload: item.qrPayload,
        scannedAt: item.scannedAt,
      }));
      const res = await syncOfflineScans(selectedEventId, payload);
      persistOfflineQueue([]);
      await refreshStats();
      setLastResult({
        tone: "valid",
        headline: "OFFLINE SCANS SYNCED",
        detail: `Uploaded ${res?.synced ?? res?.processed ?? payload.length} scan(s) to server.`,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      setLastResult({
        tone: "invalid",
        headline: "SYNC FAILED",
        detail:
          err instanceof ApiError
            ? err.message
            : "Could not sync offline scans. Will keep them queued locally.",
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setSyncingOffline(false);
    }
  };

  const processScanValue = useCallback(
    async (rawValue: string) => {
      const cleaned = rawValue.trim();
      if (!cleaned || !selectedEventId || scanning) return;

      // Debounce identical camera reads within 2.5 seconds
      const nowMs = Date.now();
      if (
        lastRawRef.current.value === cleaned &&
        nowMs - lastRawRef.current.at < 2500
      ) {
        return;
      }
      lastRawRef.current = { value: cleaned, at: nowMs };

      setScanning(true);
      const timeLabel = new Date().toLocaleTimeString();

      try {
        if (offlineMode) {
          if (manifest.length === 0) {
            setLastResult({
              tone: "invalid",
              headline: "NO OFFLINE MANIFEST",
              detail: "Download the offline manifest while online before scanning offline.",
              timestamp: timeLabel,
            });
            return;
          }

          const hashed = await sha256Hex(cleaned);
          const upper = cleaned.toUpperCase();
          const match = manifest.find((entry) => {
            const entryHash = (
              entry.qrHash ||
              entry.payloadHash ||
              entry.hash ||
              ""
            ).toLowerCase();
            return (
              (entryHash && entryHash === hashed.toLowerCase()) ||
              (entry.code && entry.code.toUpperCase() === upper) ||
              (entry.ticketId && entry.ticketId.toUpperCase() === upper)
            );
          });

          if (!match) {
            setLastResult({
              tone: "invalid",
              headline: "INVALID PASS (OFFLINE)",
              detail: "QR payload not found in cached event manifest.",
              timestamp: timeLabel,
            });
            return;
          }

          const alreadyQueued = offlineQueue.some(
            (q) =>
              q.qrPayload === cleaned ||
              (match.code && q.ticketCode === match.code)
          );
          const effectiveStatus = getEffectiveTicketStatus({
            status: match.status,
            eventStatus: assignments.find((a) => a.eventId === selectedEventId)?.status,
          }, Date.now(), assignments.find((a) => a.eventId === selectedEventId)?.endAt);
          if (
            alreadyQueued ||
            effectiveStatus === "USED" ||
            effectiveStatus === "CHECKED_IN" ||
            effectiveStatus === "SCANNED"
          ) {
            setLastResult({
              tone: "warning",
              headline: "ALREADY SCANNED",
              detail: "This pass has already been checked in.",
              attendee: match.attendeeName,
              tier: match.tierName || match.ticketTypeName,
              timestamp: timeLabel,
            });
            return;
          }

          const nextRecord: OfflineScanRecord = {
            id: `${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
            qrPayload: cleaned,
            scannedAt: new Date().toISOString(),
            ticketCode: match.code,
            attendeeName: match.attendeeName,
            tierName: match.tierName || match.ticketTypeName,
          };
          persistOfflineQueue([nextRecord, ...offlineQueue]);

          setLastResult({
            tone: "valid",
            headline: "ADMIT — OFFLINE VERIFIED",
            detail: "Queued for sync when connection returns.",
            attendee: match.attendeeName,
            tier: match.tierName || match.ticketTypeName,
            timestamp: timeLabel,
          });
          return;
        }

        // Online live verification
        const res = await submitOnlineScan(selectedEventId, {
          qrPayload: cleaned,
          code: cleaned,
          scannedAt: new Date().toISOString(),
        });

        const outcomeUpper = (res.outcome || res.status || "").toUpperCase();
        const isDuplicate =
          outcomeUpper.includes("USED") || outcomeUpper.includes("ALREADY");
        const isOk =
          res.valid === true ||
          outcomeUpper === "VALID" ||
          outcomeUpper === "CHECKED_IN" ||
          outcomeUpper === "ADMITTED";

        if (isDuplicate) {
          setLastResult({
            tone: "warning",
            headline: "ALREADY USED",
            detail: res.message || "Ticket was previously scanned at the gate.",
            attendee: res.ticket?.attendeeName,
            tier: res.ticket?.tierName || res.ticket?.ticketTypeName,
            timestamp: timeLabel,
          });
        } else if (isOk) {
          setLastResult({
            tone: "valid",
            headline: "VALID — ADMIT GUEST",
            detail: res.message || "Cryptographic pass verified and marked used.",
            attendee: res.ticket?.attendeeName,
            tier: res.ticket?.tierName || res.ticket?.ticketTypeName,
            timestamp: timeLabel,
          });
          refreshStats();
        } else {
          setLastResult({
            tone: "invalid",
            headline: "REJECTED",
            detail: res.message || "Ticket could not be validated.",
            timestamp: timeLabel,
          });
        }
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : "Pass verification failed.";
        const isAlreadyUsed = /already|used|scanned/i.test(msg);
        setLastResult({
          tone: isAlreadyUsed ? "warning" : "invalid",
          headline: isAlreadyUsed ? "ALREADY USED" : "INVALID PASS",
          detail: msg,
          timestamp: timeLabel,
        });
      } finally {
        setScanning(false);
        setManualInput("");
      }
    },
    [
      selectedEventId,
      scanning,
      offlineMode,
      manifest,
      offlineQueue,
      persistOfflineQueue,
      refreshStats,
    ]
  );

  // Stop camera helper
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  // Start rear camera + BarcodeDetector loop
  const startCamera = async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraSupported(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraSupported(false);
      setCameraActive(false);
    }
  };

  useEffect(() => {
    if (!cameraActive) return;

    const DetectorCtor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
    ).BarcodeDetector;

    if (!DetectorCtor) {
      setCameraSupported(false);
      stopCamera();
      return;
    }

    const detector = new DetectorCtor({ formats: ["qr_code"] });
    const interval = setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const codes = await detector.detect(videoRef.current);
        const first = codes[0]?.rawValue;
        if (first) {
          processScanValue(first);
        }
      } catch {
        // Ignore single-frame detection errors
      }
    }, 450);

    return () => clearInterval(interval);
  }, [cameraActive, processScanValue, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const scannedCount = stats?.scanned ?? stats?.checkedIn ?? 0;
  const totalCount = stats?.totalTickets ?? stats?.total ?? 0;
  const progressPct =
    totalCount > 0 ? Math.min(100, Math.round((scannedCount / totalCount) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#070707] text-white py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header & Connectivity Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
              Gate Access Control
            </p>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-0.5">
              Gate Scanner
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setOfflineMode((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-mono font-bold uppercase transition ${
              offlineMode
                ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                : "border-[#9ee04a]/40 bg-[#9ee04a]/10 text-[#9ee04a]"
            }`}
          >
            {offlineMode ? (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                <span>Offline Mode</span>
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5" />
                <span>Live Online</span>
              </>
            )}
          </button>
        </div>

        {/* Assigned Event Selector */}
        {loadingEvents ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex items-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
            <span>Loading assigned gate events...</span>
          </div>
        ) : assignments.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 text-center space-y-2">
            <QrCode className="h-7 w-7 text-[#9ee04a] mx-auto" />
            <p className="text-sm font-bold">No gate assignments found</p>
            <p className="text-xs text-white/60">
              Ask an event organizer to add your account as gate staff.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-4 space-y-3">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-white/60">
                Active Gate Event
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => {
                  setSelectedEventId(e.target.value);
                  setLastResult(null);
                }}
                className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm font-bold text-white focus:border-[#9ee04a] focus:outline-none"
              >
                {assignments.map((item) => {
                  const id = item.eventId || item.event?.id || "";
                  const title =
                    item.eventTitle || item.event?.title || `Event ${id.slice(-6)}`;
                  return (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  );
                })}
              </select>

              {/* Live Check-In Progress */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="inline-flex items-center gap-1.5 text-white/70">
                    <Users className="h-3.5 w-3.5 text-[#9ee04a]" />
                    <span>
                      Checked In: <strong className="text-white">{scannedCount}</strong> /{" "}
                      {totalCount} ({progressPct}%)
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={loadingStats || offlineMode}
                    onClick={refreshStats}
                    className="inline-flex items-center gap-1 text-[#9ee04a] hover:underline disabled:opacity-40"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingStats ? "animate-spin" : ""}`}
                    />
                    <span>Refresh</span>
                  </button>
                </div>
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#9ee04a] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Instant Verification Banner */}
            {lastResult && (
              <div
                className={`rounded-2xl border p-5 space-y-1.5 ${
                  lastResult.tone === "valid"
                    ? "border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a]"
                    : lastResult.tone === "warning"
                    ? "border-amber-400 bg-amber-500/15 text-amber-300"
                    : "border-rose-500 bg-rose-500/15 text-rose-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-sm font-black uppercase">
                    {lastResult.tone === "valid" ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0" />
                    ) : lastResult.tone === "warning" ? (
                      <AlertTriangle className="h-5 w-5 shrink-0" />
                    ) : (
                      <XCircle className="h-5 w-5 shrink-0" />
                    )}
                    <span>{lastResult.headline}</span>
                  </div>
                  <span className="text-[11px] font-mono opacity-75">
                    {lastResult.timestamp}
                  </span>
                </div>
                <p className="text-xs text-white/90">{lastResult.detail}</p>
                {(lastResult.attendee || lastResult.tier) && (
                  <p className="text-xs font-mono text-white pt-1">
                    {lastResult.attendee && <span>Holder: {lastResult.attendee}</span>}
                    {lastResult.attendee && lastResult.tier && <span> • </span>}
                    {lastResult.tier && <span>Tier: {lastResult.tier}</span>}
                  </p>
                )}
              </div>
            )}

            {/* Camera & Manual Scan Box */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold uppercase font-mono">
                  QR & Pass Code Reader
                </h2>
                {cameraSupported && (
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : startCamera}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-3.5 py-2 text-xs font-mono font-extrabold uppercase text-black"
                  >
                    {cameraActive ? (
                      <>
                        <CameraOff className="h-3.5 w-3.5" />
                        <span>Stop Camera</span>
                      </>
                    ) : (
                      <>
                        <Camera className="h-3.5 w-3.5" />
                        <span>Open Camera</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {cameraActive && (
                <div className="relative overflow-hidden rounded-xl border border-[#9ee04a]/40 bg-black aspect-video">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 border-2 border-dashed border-[#9ee04a]/60 m-8 rounded-xl pointer-events-none" />
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  processScanValue(manualInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Scan with handheld reader or enter ticket code (e.g. CEZ8TZRA)..."
                  className="flex-1 rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={scanning || !manualInput.trim()}
                  className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-40 px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
                >
                  {scanning ? "Verifying..." : "Verify Pass"}
                </button>
              </form>
            </div>

            {/* Offline Manifest & Sync Queue */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold font-mono uppercase">
                    Offline Resilience & Batch Sync
                  </h2>
                  <p className="text-xs text-white/60 mt-0.5">
                    Cached passes: <strong className="text-white">{manifest.length}</strong>
                    {manifestUpdatedAt && (
                      <> • Updated {new Date(manifestUpdatedAt).toLocaleTimeString()}</>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={downloadingManifest || offlineMode}
                    onClick={handleDownloadManifest}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] disabled:opacity-40 px-3.5 py-2 text-xs font-mono font-bold uppercase text-white"
                  >
                    <DownloadCloud className="h-3.5 w-3.5 text-[#9ee04a]" />
                    <span>
                      {downloadingManifest ? "Downloading..." : "Cache Manifest"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={syncingOffline || offlineMode || offlineQueue.length === 0}
                    onClick={handleSyncOfflineQueue}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-40 px-3.5 py-2 text-xs font-mono font-extrabold uppercase text-black"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    <span>
                      {syncingOffline
                        ? "Syncing..."
                        : `Sync Queue (${offlineQueue.length})`}
                    </span>
                  </button>
                </div>
              </div>

              {offlineQueue.length > 0 && (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs font-mono text-amber-200">
                  {offlineQueue.length} offline check-in(s) waiting to sync to the backend.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
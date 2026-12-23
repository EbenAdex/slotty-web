"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Ticket,
  Download,
  CalendarPlus,
  RotateCcw,
  CreditCard,
  Loader2,
  CheckCircle2,
  AlertCircle,
  History,
  Receipt,
  XCircle,
  Video,
  ExternalLink,
  X,
  BadgeCheck,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { downloadProtectedFile, fetchProtectedObjectUrl } from "@/lib/download-file";
import {
  getTicketDetail,
  getTicketHistory,
  getEventOnlineAccess,
  getOrderReceipt,
  cancelUnpaidOrder,
  getMyRefundRequests,
  TicketDetailDto,
  TicketScanHistoryItemDto,
  OrderReceiptDto,
  OnlineAccessDto,
  RefundRequestItemDto,
} from "@/lib/slotty-discovery";
import { formatNairaFromMinor } from "@/types/api";
import {
  getEffectiveTicketStatus,
  getTicketStatusBadgeClass,
  isTicketPassActive,
} from "@/lib/event-expiry";

interface EmbeddedHostDto {
  id?: string;
  hostId?: string;
  displayName?: string | null;
  organisationName?: string | null;
}

interface TicketItemDto {
  id: string;
  code?: string;
  qrPayload?: string;
  qrToken?: string;
  status: string;
  tierName?: string;
  ticketTypeName?: string;
  eventId?: string;
  eventTitle?: string;
  eventSlug?: string;
  venueName?: string;
  startsAt?: string;
  startAt?: string;
  endsAt?: string;
  endAt?: string;
  eventEndAt?: string;
  eventEndsAt?: string;
  eventStatus?: string;
  hostId?: string;
  hostName?: string;
  host?: EmbeddedHostDto | null;
  hostProfile?: EmbeddedHostDto | null;
  isOnline?: boolean;
  orderReference?: string;
  event?: {
    id?: string;
    slug?: string;
    title?: string;
    venueName?: string;
    startsAt?: string;
    startAt?: string;
    endsAt?: string;
    endAt?: string;
    status?: string;
    isOnline?: boolean;
    hostId?: string;
    host?: EmbeddedHostDto | null;
    hostProfile?: EmbeddedHostDto | null;
  };
}

interface EventMetaFallback {
  slug?: string | null;
  title?: string | null;
  venueName?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  status?: string | null;
  hostId?: string | null;
  hostName?: string | null;
}

interface OrderItemDto {
  reference: string;
  status: string;
  totalMinor: number;
  eventTitle?: string;
  createdAt?: string;
}

const ATTENDED_STATUSES = new Set(["USED", "CHECKED_IN", "SCANNED"]);
const ENDED_TICKET_STATUSES = new Set(["EXPIRED", "ENDED", "CLOSED"]);

function getTicketMetaKey(t: Partial<TicketItemDto>): string {
  return t.eventSlug || t.event?.slug || t.eventId || t.event?.id || "";
}

function resolveTicketStartAt(
  t: Partial<TicketItemDto>,
  fallback?: EventMetaFallback
): string | null {
  return (
    t.startAt ||
    t.startsAt ||
    t.event?.startAt ||
    t.event?.startsAt ||
    fallback?.startAt ||
    null
  );
}

function resolveTicketEndAt(
  t: Partial<TicketItemDto>,
  fallback?: EventMetaFallback
): string | null {
  return (
    t.endAt ||
    t.endsAt ||
    t.eventEndAt ||
    t.eventEndsAt ||
    t.event?.endAt ||
    t.event?.endsAt ||
    fallback?.endAt ||
    null
  );
}

function resolveTicketEventSlug(
  t: Partial<TicketItemDto>,
  fallback?: EventMetaFallback
): string | null {
  return t.eventSlug || t.event?.slug || fallback?.slug || null;
}

function resolveTicketHostId(
  t: Partial<TicketItemDto>,
  fallback?: EventMetaFallback
): string | null {
  return (
    t.hostProfile?.hostId ||
    t.host?.hostId ||
    t.host?.id ||
    t.hostId ||
    t.event?.hostProfile?.hostId ||
    t.event?.host?.hostId ||
    t.event?.host?.id ||
    t.event?.hostId ||
    fallback?.hostId ||
    null
  );
}

function resolveTicketHostName(
  t: Partial<TicketItemDto>,
  fallback?: EventMetaFallback
): string | null {
  return (
    t.hostProfile?.displayName ||
    t.host?.displayName ||
    t.hostProfile?.organisationName ||
    t.host?.organisationName ||
    t.hostName ||
    t.event?.hostProfile?.displayName ||
    t.event?.host?.displayName ||
    t.event?.hostProfile?.organisationName ||
    t.event?.host?.organisationName ||
    fallback?.hostName ||
    null
  );
}

function resolveTicketEffectiveStatus(
  t: Partial<TicketItemDto>,
  fallback?: EventMetaFallback
): string {
  return getEffectiveTicketStatus({
    status: t.status,
    endAt: resolveTicketEndAt(t, fallback),
    endsAt: t.endsAt,
    eventEndAt: t.eventEndAt,
    eventEndsAt: t.eventEndsAt,
    eventStatus: t.eventStatus || t.event?.status || fallback?.status,
    event: t.event,
  });
}

function getTicketDisplayLabel(effectiveStatus: string): string {
  const upper = effectiveStatus.toUpperCase().trim();
  if (ATTENDED_STATUSES.has(upper)) return "ATTENDED";
  if (ENDED_TICKET_STATUSES.has(upper)) return "PAST • HAD TICKET";
  return upper;
}

function TicketQrGraphic({
  ticketId,
  value,
  code,
}: {
  ticketId: string;
  value: string;
  code: string;
}) {
  const [imgSrc, setImgSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;

    (async () => {
      try {
        const objectUrl = await fetchProtectedObjectUrl(
          `/api/v1/tickets/${encodeURIComponent(ticketId)}/qr.png`
        );
        if (!active) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        createdObjectUrl = objectUrl;
        setImgSrc(objectUrl);
      } catch {
        // Fallback to local QR generation if backend PNG is unavailable
        try {
          const dataUrl = await QRCode.toDataURL(value, {
            width: 180,
            margin: 2,
            color: { dark: "#070707", light: "#ffffff" },
          });
          if (active) setImgSrc(dataUrl);
        } catch {
          if (active) setImgSrc(null);
        }
      }
    })();

    return () => {
      active = false;
      if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
    };
  }, [ticketId, value]);

  return (
    <div className="mt-3 rounded-xl border border-white/15 bg-[#141414] p-3.5 flex items-center gap-4">
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={`QR Pass ${code}`}
          className="h-24 w-24 rounded-lg bg-white p-1 shrink-0 object-contain"
        />
      ) : (
        <div className="h-24 w-24 rounded-lg bg-white/10 animate-pulse shrink-0" />
      )}
      <div className="min-w-0 space-y-1">
        <p className="text-[10px] font-mono uppercase tracking-wider text-[#9ee04a]">
          Gate Scan Code
        </p>
        <p className="text-sm font-mono font-extrabold tracking-widest text-white">
          {code}
        </p>
        <p className="text-[11px] text-white/55">
          Present this QR code at the venue entrance for instant validation.
        </p>
      </div>
    </div>
  );
}

export default function MyTicketsPage() {
  const [tickets, setTickets] = useState<TicketItemDto[]>([]);
  const [orders, setOrders] = useState<OrderItemDto[]>([]);
  const [refunds, setRefunds] = useState<RefundRequestItemDto[]>([]);
  const [eventMetaMap, setEventMetaMap] = useState<Record<string, EventMetaFallback>>({});
  const [loading, setLoading] = useState(true);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Refund modal state
  const [refundRef, setRefundRef] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // Pass Inspector (Detail + Scan History) modal state
  const [inspectingTicketId, setInspectingTicketId] = useState<string | null>(null);
  const [inspectDetail, setInspectDetail] = useState<TicketDetailDto | null>(null);
  const [inspectHistory, setInspectHistory] = useState<TicketScanHistoryItemDto[]>([]);
  const [loadingInspect, setLoadingInspect] = useState(false);

  // Order Receipt modal state
  const [receiptModal, setReceiptModal] = useState<OrderReceiptDto | null>(null);

  // Online Event Access modal state
  const [onlineModal, setOnlineModal] = useState<{
    title: string;
    access: OnlineAccessDto;
  } | null>(null);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    try {
      const [ticketsRes, ordersRes, refundsRes] = await Promise.all([
        apiRequest<TicketItemDto[] | { items?: TicketItemDto[] }>("/api/v1/tickets").catch(
          () => []
        ),
        apiRequest<OrderItemDto[] | { items?: OrderItemDto[] }>("/api/v1/orders").catch(
          () => []
        ),
        getMyRefundRequests().catch(() => []),
      ]);

      const fetchedTickets = Array.isArray(ticketsRes) ? ticketsRes : ticketsRes?.items || [];
      setTickets(fetchedTickets);
      setOrders(Array.isArray(ordersRes) ? ordersRes : ordersRes?.items || []);
      setRefunds(refundsRes);

      // Deduplicated lookup for missing endAt, slug, or hostId on ticket rows
      const lookupKeys = Array.from(
        new Set(
          fetchedTickets
            .filter(
              (t) =>
                !resolveTicketEndAt(t) ||
                !resolveTicketHostId(t) ||
                !resolveTicketEventSlug(t)
            )
            .map((t) => getTicketMetaKey(t))
            .filter(Boolean)
        )
      );

      if (lookupKeys.length > 0) {
        const entries = await Promise.all(
          lookupKeys.map(async (key) => {
            try {
              const ev = await apiRequest<{
                id?: string;
                slug?: string;
                title?: string;
                venueName?: string;
                venue?: { name?: string };
                startAt?: string;
                startsAt?: string;
                endAt?: string;
                endsAt?: string;
                status?: string;
                hostId?: string;
                host?: EmbeddedHostDto | null;
                hostProfile?: EmbeddedHostDto | null;
              }>(`/api/v1/events/${encodeURIComponent(key)}`, { skipAuth: true });

              return [
                key,
                ev.id || null,
                {
                  slug: ev.slug || null,
                  title: ev.title || null,
                  venueName: ev.venue?.name || ev.venueName || null,
                  startAt: ev.startAt || ev.startsAt || null,
                  endAt: ev.endAt || ev.endsAt || null,
                  status: ev.status || null,
                  hostId:
                    ev.hostProfile?.hostId ||
                    ev.host?.hostId ||
                    ev.host?.id ||
                    ev.hostId ||
                    null,
                  hostName:
                    ev.hostProfile?.displayName ||
                    ev.host?.displayName ||
                    ev.hostProfile?.organisationName ||
                    ev.host?.organisationName ||
                    null,
                } as EventMetaFallback,
              ] as const;
            } catch {
              return null;
            }
          })
        );

        const metaMap: Record<string, EventMetaFallback> = {};
        for (const entry of entries) {
          if (!entry) continue;
          const [key, id, meta] = entry;
          metaMap[key] = meta;
          if (id) metaMap[id] = meta;
          if (meta.slug) metaMap[meta.slug] = meta;
        }
        setEventMetaMap(metaMap);
      } else {
        setEventMetaMap({});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const { activeTickets, pastTickets } = useMemo(() => {
    const active: { ticket: TicketItemDto; effectiveStatus: string; fallback?: EventMetaFallback }[] = [];
    const past: {
      ticket: TicketItemDto;
      effectiveStatus: string;
      fallback?: EventMetaFallback;
      sortMs: number;
    }[] = [];

    for (const t of tickets) {
      const metaKey = getTicketMetaKey(t);
      const fallback = metaKey ? eventMetaMap[metaKey] : undefined;
      const effectiveStatus = resolveTicketEffectiveStatus(t, fallback);

      if (isTicketPassActive(effectiveStatus)) {
        active.push({ ticket: t, effectiveStatus, fallback });
      } else {
        const refIso = resolveTicketEndAt(t, fallback) || resolveTicketStartAt(t, fallback);
        const parsed = refIso ? Date.parse(refIso) : NaN;
        past.push({
          ticket: t,
          effectiveStatus,
          fallback,
          sortMs: Number.isFinite(parsed) ? parsed : 0,
        });
      }
    }

    past.sort((a, b) => b.sortMs - a.sortMs);
    return { activeTickets: active, pastTickets: past };
  }, [tickets, eventMetaMap]);

  const handleDownload = async (
    ticketId: string,
    kind: "pdf" | "ics",
    label: string
  ) => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyId(`${ticketId}-${kind}`);
    try {
      const path =
        kind === "pdf"
          ? `/api/v1/tickets/${encodeURIComponent(ticketId)}/pdf`
          : `/api/v1/tickets/${encodeURIComponent(ticketId)}/calendar.ics`;
      const ext = kind === "pdf" ? "pdf" : "ics";
      await downloadProtectedFile(path, `slotty-ticket-${label}.${ext}`);
    } catch (err) {
      setBannerErr(
        err instanceof Error
          ? err.message
          : `Could not download ${kind.toUpperCase()} pass right now.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenPassInspector = async (ticketId: string) => {
    setBannerErr(null);
    setInspectingTicketId(ticketId);
    setInspectDetail(null);
    setInspectHistory([]);
    setLoadingInspect(true);
    try {
      const [detail, history] = await Promise.all([
        getTicketDetail(ticketId),
        getTicketHistory(ticketId).catch(() => []),
      ]);
      setInspectDetail(detail);
      setInspectHistory(history);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not load pass details.");
      setInspectingTicketId(null);
    } finally {
      setLoadingInspect(false);
    }
  };

  const handleOpenOnlineAccess = async (ticket: TicketItemDto, resolvedTitle: string) => {
    const eventId = ticket.eventId || ticket.event?.id;
    if (!eventId) {
      setBannerErr("Online access link is not available for this ticket.");
      return;
    }
    setBannerErr(null);
    setBusyId(`online-${ticket.id}`);
    try {
      const access = await getEventOnlineAccess(eventId);
      setOnlineModal({ title: resolvedTitle, access });
    } catch (err) {
      setBannerErr(
        err instanceof ApiError ? err.message : "Could not fetch virtual event joining link."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenReceipt = async (reference: string) => {
    setBannerErr(null);
    setBusyId(`receipt-${reference}`);
    try {
      const receipt = await getOrderReceipt(reference);
      setReceiptModal(receipt);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not load order receipt.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelOrder = async (reference: string) => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyId(`cancel-${reference}`);
    try {
      await cancelUnpaidOrder(reference);
      setBannerMsg(`Order ${reference} has been cancelled and reserved tickets released.`);
      await loadWallet();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not cancel order.");
    } finally {
      setBusyId(null);
    }
  };

  const handleResumeOrderPayment = async (reference: string) => {
    setBannerErr(null);
    setBusyId(`pay-${reference}`);
    try {
      const res = await apiRequest<{
        authorizationUrl?: string;
        paymentUrl?: string;
        data?: { authorizationUrl?: string };
      }>(`/api/v1/orders/${encodeURIComponent(reference)}/pay`, {
        method: "POST",
      });
      const url = res?.authorizationUrl || res?.paymentUrl || res?.data?.authorizationUrl;
      if (url) {
        window.location.href = url;
      } else {
        setBannerErr("Paystack payment link was not returned for this order.");
      }
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not resume payment.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundRef || !refundReason.trim()) return;
    setBannerErr(null);
    setBannerMsg(null);
    setSubmittingRefund(true);
    try {
      await apiRequest(
        `/api/v1/orders/${encodeURIComponent(refundRef)}/refund-requests`,
        {
          method: "POST",
          body: { reason: refundReason.trim() },
        }
      );
      setBannerMsg(`Refund request submitted for order ${refundRef}.`);
      setRefundRef(null);
      setRefundReason("");
      await loadWallet();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Refund request failed.");
    } finally {
      setSubmittingRefund(false);
    }
  };

  const renderTicketCard = (
    t: TicketItemDto,
    effectiveStatus: string,
    fallbackMeta?: EventMetaFallback
  ) => {
    const tierLabel = t.tierName || t.ticketTypeName || "Standard Pass";
    const shortCode = t.code || t.id.slice(-8).toUpperCase();
    const qrValue = t.qrPayload || t.qrToken || t.code || t.id;
    const passActive = isTicketPassActive(effectiveStatus);
    const wasAttended = ATTENDED_STATUSES.has(effectiveStatus);
    const hadTicketEnded = ENDED_TICKET_STATUSES.has(effectiveStatus);
    const badgeLabel = getTicketDisplayLabel(effectiveStatus);
    const resolvedEndAt = resolveTicketEndAt(t, fallbackMeta);
    const resolvedStartAt = resolveTicketStartAt(t, fallbackMeta);
    const endMs = resolvedEndAt ? Date.parse(resolvedEndAt) : NaN;
    const startMs = resolvedStartAt ? Date.parse(resolvedStartAt) : NaN;

    const linkedOrder =
      orders.find((o) => o.reference === t.orderReference) ||
      (orders.length === 1 ? orders[0] : undefined);
    const resolvedTitle =
      t.eventTitle ||
      t.event?.title ||
      fallbackMeta?.title ||
      linkedOrder?.eventTitle ||
      "Slotty Verified Event";
    const resolvedVenue = t.venueName || t.event?.venueName || fallbackMeta?.venueName;
    const resolvedEventSlug = resolveTicketEventSlug(t, fallbackMeta);
    const resolvedHostId = resolveTicketHostId(t, fallbackMeta);
    const resolvedHostName = resolveTicketHostName(t, fallbackMeta);
    const hasOnlineAccess =
      passActive && Boolean(t.isOnline || t.event?.isOnline || t.eventId || t.event?.id);

    return (
      <div
        key={t.id}
        className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
          passActive ? "border-white/15 bg-[#0f0f0f]" : "border-white/10 bg-[#0c0c0c]"
        }`}
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${getTicketStatusBadgeClass(
                effectiveStatus
              )}`}
            >
              {badgeLabel}
            </span>
            <span className="text-[11px] font-mono text-white/50">{shortCode}</span>
          </div>

          <h3 className="text-lg font-extrabold">{resolvedTitle}</h3>
          <p className="text-xs font-mono text-[#9ee04a]">{tierLabel}</p>
          {resolvedHostName && (
            <p className="text-[11px] font-mono text-white/60">
              Hosted by <span className="text-white/85">{resolvedHostName}</span>
            </p>
          )}
          {resolvedVenue && <p className="text-xs text-white/60">{resolvedVenue}</p>}
          {Number.isFinite(endMs) ? (
            <p className="text-[11px] font-mono text-white/45">
              {hadTicketEnded || !passActive ? "Ended: " : "Ends: "}
              {new Date(endMs).toLocaleString("en-NG", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          ) : Number.isFinite(startMs) ? (
            <p className="text-[11px] font-mono text-white/45">
              Date:{" "}
              {new Date(startMs).toLocaleString("en-NG", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          ) : null}

          {passActive ? (
            <TicketQrGraphic ticketId={t.id} value={qrValue} code={shortCode} />
          ) : (
            <div className="mt-3 rounded-xl border border-white/10 bg-black/40 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5">
                {wasAttended && <BadgeCheck className="h-3.5 w-3.5 text-sky-300" />}
                <p
                  className={`text-[10px] font-mono uppercase tracking-wider ${
                    wasAttended ? "text-sky-300" : "text-zinc-400"
                  }`}
                >
                  {wasAttended
                    ? "Verified Attendance"
                    : hadTicketEnded
                    ? "Completed Event • Ticket Record"
                    : `Gate Pass ${effectiveStatus}`}
                </p>
              </div>
              <p className="text-sm font-mono font-extrabold tracking-widest text-white/55">
                {shortCode}
              </p>
              <p className="text-[11px] text-white/45">
                {wasAttended
                  ? "You attended this event — your pass was scanned at the venue gate."
                  : hadTicketEnded
                  ? "You held a ticket for this completed event. It is no longer valid for entry."
                  : "This ticket is no longer valid for venue entry."}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-2 border-t border-white/10 pt-3">
          {(resolvedEventSlug || resolvedHostId) && (
            <div className="flex flex-wrap gap-2">
              {resolvedEventSlug && (
                <Link
                  href={`/events/${encodeURIComponent(resolvedEventSlug)}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-1.5 text-[11px] font-mono font-bold uppercase text-white/85"
                >
                  <span>View Event</span>
                  <ExternalLink className="h-3 w-3 text-[#9ee04a]" />
                </Link>
              )}
              {resolvedHostId && (
                <Link
                  href={`/hosts/${encodeURIComponent(resolvedHostId)}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-1.5 text-[11px] font-mono font-bold uppercase text-white/85"
                >
                  <span>Host Profile</span>
                  <ExternalLink className="h-3 w-3 text-[#9ee04a]" />
                </Link>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyId === `${t.id}-pdf`}
              onClick={() => handleDownload(t.id, "pdf", shortCode)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-mono font-extrabold uppercase ${
                passActive
                  ? "bg-[#9ee04a] hover:bg-[#b2ee62] text-black"
                  : "border border-white/15 bg-white/10 hover:bg-white/15 text-white"
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {busyId === `${t.id}-pdf`
                  ? "Downloading..."
                  : passActive
                  ? "PDF Pass"
                  : "PDF Record"}
              </span>
            </button>

            {passActive && (
              <button
                type="button"
                disabled={busyId === `${t.id}-ics`}
                onClick={() => handleDownload(t.id, "ics", shortCode)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-2 text-xs font-mono font-bold uppercase text-white"
              >
                <CalendarPlus className="h-3.5 w-3.5 text-[#9ee04a]" />
                <span>Calendar</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleOpenPassInspector(t.id)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#151515] hover:border-white/30 px-3 py-1.5 text-[11px] font-mono font-bold uppercase text-white/80"
            >
              <History className="h-3.5 w-3.5 text-[#9ee04a]" />
              <span>Pass Details &amp; Scans</span>
            </button>

            {hasOnlineAccess && (
              <button
                type="button"
                disabled={busyId === `online-${t.id}`}
                onClick={() => handleOpenOnlineAccess(t, resolvedTitle)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#151515] hover:border-[#9ee04a] px-3 py-1.5 text-[11px] font-mono font-bold uppercase text-[#9ee04a]"
              >
                <Video className="h-3.5 w-3.5" />
                <span>{busyId === `online-${t.id}` ? "Checking..." : "Online Link"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
              Cryptographic Pass Wallet
            </p>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
              My Tickets &amp; History
            </h1>
          </div>
          <Link
            href="/events"
            className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
          >
            Explore Events
          </Link>
        </div>

        {bannerErr && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{bannerErr}</span>
          </div>
        )}
        {bannerMsg && (
          <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Syncing your verified passes...</span>
          </div>
        ) : (
          <>
            {/* Active & Upcoming QR Passes */}
            <div className="space-y-4">
              <h2 className="text-base font-extrabold">
                Active &amp; Upcoming Passes ({activeTickets.length})
              </h2>
              {tickets.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-8 text-center space-y-3">
                  <Ticket className="h-8 w-8 text-[#9ee04a] mx-auto" />
                  <p className="text-sm font-bold">No tickets in your wallet yet</p>
                  <p className="text-xs text-white/60">
                    Passes purchased with your account email appear here automatically.
                  </p>
                </div>
              ) : activeTickets.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 text-xs font-mono text-white/60">
                  No active upcoming passes right now. Your past event tickets stay saved below.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeTickets.map(({ ticket, effectiveStatus, fallback }) =>
                    renderTicketCard(ticket, effectiveStatus, fallback)
                  )}
                </div>
              )}
            </div>

            {/* Past Events & Attendance History */}
            {pastTickets.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-base font-extrabold text-white/85">
                    Past Events &amp; Attendance History ({pastTickets.length})
                  </h2>
                  <span className="text-[11px] font-mono text-white/45">
                    Permanent record of events you held tickets for or attended
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pastTickets.map(({ ticket, effectiveStatus, fallback }) =>
                    renderTicketCard(ticket, effectiveStatus, fallback)
                  )}
                </div>
              </div>
            )}

            {/* Order History & Receipts */}
            <div className="space-y-4">
              <h2 className="text-base font-extrabold">Order History ({orders.length})</h2>
              {orders.length === 0 ? (
                <p className="text-xs font-mono text-white/50">No orders recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {orders.map((ord) => {
                    const upper = (ord.status || "").toUpperCase();
                    const isPending = upper === "PENDING";
                    const isPaid = upper === "PAID" || upper === "CONFIRMED";

                    return (
                      <div
                        key={ord.reference}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0f0f0f] px-5 py-4"
                      >
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold">
                            {ord.eventTitle || ord.reference}
                          </p>
                          <p className="text-xs font-mono text-white/55">
                            Ref: <span className="text-white">{ord.reference}</span> •{" "}
                            {formatNairaFromMinor(ord.totalMinor || 0)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-mono font-bold uppercase text-[#9ee04a]">
                            {ord.status}
                          </span>

                          <button
                            type="button"
                            disabled={busyId === `receipt-${ord.reference}`}
                            onClick={() => handleOpenReceipt(ord.reference)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono font-bold uppercase text-white/85"
                          >
                            <Receipt className="h-3.5 w-3.5 text-[#9ee04a]" />
                            <span>Receipt</span>
                          </button>

                          {isPending && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === `pay-${ord.reference}`}
                                onClick={() => handleResumeOrderPayment(ord.reference)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3 py-1.5 text-xs font-mono font-extrabold uppercase text-black"
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                                <span>Pay Now</span>
                              </button>

                              <button
                                type="button"
                                disabled={busyId === `cancel-${ord.reference}`}
                                onClick={() => handleCancelOrder(ord.reference)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-mono font-bold uppercase text-rose-300"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Cancel</span>
                              </button>
                            </>
                          )}

                          {isPaid && (
                            <button
                              type="button"
                              onClick={() => setRefundRef(ord.reference)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-rose-400 px-3 py-1.5 text-xs font-mono font-bold uppercase text-white/80 hover:text-rose-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Request Refund</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Refund Requests Tracker */}
            {refunds.length > 0 && (
              <div className="space-y-4">
                <h2 className="text-base font-extrabold">
                  Refund Requests ({refunds.length})
                </h2>
                <div className="space-y-2.5">
                  {refunds.map((rf) => (
                    <div
                      key={rf.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0f0f0f] px-5 py-4"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-mono text-white">
                          Order: <span className="text-[#9ee04a]">{rf.orderReference}</span>
                          {typeof rf.amountMinor === "number" && (
                            <> • {formatNairaFromMinor(rf.amountMinor)}</>
                          )}
                        </p>
                        {rf.reason && (
                          <p className="text-xs text-white/65">Reason: {rf.reason}</p>
                        )}
                        {rf.adminNote && (
                          <p className="text-xs font-mono text-amber-300">
                            Admin Note: {rf.adminNote}
                          </p>
                        )}
                      </div>
                      <span className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-mono font-bold uppercase text-[#9ee04a]">
                        {rf.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Refund Request Modal */}
        {refundRef && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={handleSubmitRefund}
              className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
            >
              <h3 className="text-lg font-extrabold">Request Order Refund</h3>
              <p className="text-xs font-mono text-white/65">
                Order Reference: <strong className="text-[#9ee04a]">{refundRef}</strong>
              </p>

              <div>
                <label className="block text-xs font-mono text-white/75 mb-1">
                  Reason for Refund *
                </label>
                <textarea
                  rows={3}
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Explain why you are requesting a refund..."
                  className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRefundRef(null);
                    setRefundReason("");
                  }}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund}
                  className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  {submittingRefund ? "Submitting..." : "Submit Refund Request"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Pass Inspector & Scan History Modal */}
        {inspectingTicketId && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-lg rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold">Cryptographic Pass Details</h3>
                <button
                  type="button"
                  onClick={() => setInspectingTicketId(null)}
                  className="rounded-lg p-1.5 text-white/60 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {loadingInspect ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
                  <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
                  <span>Loading pass metadata &amp; gate logs...</span>
                </div>
              ) : (
                <>
                  {inspectDetail &&
                    (() => {
                      const detailRecord = inspectDetail as unknown as Partial<TicketItemDto>;
                      const detailWalletTicket = tickets.find(
                        (tk) => tk.id === inspectDetail.id
                      );
                      const detailMetaKey =
                        getTicketMetaKey(detailRecord) ||
                        (detailWalletTicket ? getTicketMetaKey(detailWalletTicket) : "");
                      const detailFallback = detailMetaKey
                        ? eventMetaMap[detailMetaKey]
                        : undefined;
                      const mergedDetail: Partial<TicketItemDto> = {
                        status: inspectDetail.status,
                        endAt:
                          detailRecord.endAt ||
                          detailRecord.endsAt ||
                          detailRecord.eventEndAt ||
                          detailRecord.eventEndsAt ||
                          detailRecord.event?.endAt ||
                          detailRecord.event?.endsAt ||
                          detailWalletTicket?.endAt ||
                          detailWalletTicket?.endsAt ||
                          detailWalletTicket?.eventEndAt ||
                          detailWalletTicket?.eventEndsAt ||
                          detailWalletTicket?.event?.endAt ||
                          detailWalletTicket?.event?.endsAt,
                        eventStatus:
                          detailRecord.eventStatus ||
                          detailRecord.event?.status ||
                          detailWalletTicket?.eventStatus ||
                          detailWalletTicket?.event?.status,
                        event: detailRecord.event || detailWalletTicket?.event,
                      };
                      const detailStatus = resolveTicketEffectiveStatus(
                        mergedDetail,
                        detailFallback
                      );
                      const detailActive = isTicketPassActive(detailStatus);

                      return (
                        <div className="rounded-xl border border-white/10 bg-[#171717] p-4 space-y-2 text-xs font-mono">
                          <div className="flex justify-between">
                            <span className="text-white/50">PASS ID</span>
                            <span className="text-white">{inspectDetail.id}</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-white/50">STATUS</span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getTicketStatusBadgeClass(
                                detailStatus
                              )}`}
                            >
                              {getTicketDisplayLabel(detailStatus)}
                            </span>
                          </div>
                          {inspectDetail.attendeeName && (
                            <div className="flex justify-between">
                              <span className="text-white/50">HOLDER</span>
                              <span>{inspectDetail.attendeeName}</span>
                            </div>
                          )}
                          {inspectDetail.orderReference && (
                            <div className="flex justify-between">
                              <span className="text-white/50">ORDER REF</span>
                              <span>{inspectDetail.orderReference}</span>
                            </div>
                          )}
                          {(inspectDetail.qrPayload || inspectDetail.qrToken) && (
                            <div className="pt-2 border-t border-white/10">
                              <span className="text-white/50 block mb-1">SIGNED PAYLOAD</span>
                              {detailActive ? (
                                <code className="block break-all text-[11px] text-white/80 bg-black/40 p-2 rounded-lg">
                                  {inspectDetail.qrPayload || inspectDetail.qrToken}
                                </code>
                              ) : (
                                <p className="text-[11px] text-zinc-400 bg-black/40 p-2 rounded-lg">
                                  Hidden because this pass is{" "}
                                  {getTicketDisplayLabel(detailStatus).toLowerCase()}.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                  <div className="space-y-2">
                    <h4 className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
                      Gate Scan History ({inspectHistory.length})
                    </h4>
                    {inspectHistory.length === 0 ? (
                      <p className="text-xs text-white/55 rounded-xl border border-white/10 bg-[#171717] p-3">
                        No gate scans recorded for this pass yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {inspectHistory.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="rounded-xl border border-white/10 bg-[#171717] p-3 text-xs font-mono flex items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-white font-bold">
                                {item.outcome || item.status || "SCANNED"}
                              </p>
                              <p className="text-[11px] text-white/55">
                                {new Date(item.scannedAt).toLocaleString()}
                                {item.gateName ? ` • ${item.gateName}` : ""}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Order Receipt Modal */}
        {receiptModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold">Order Receipt</h3>
                <button
                  type="button"
                  onClick={() => setReceiptModal(null)}
                  className="rounded-lg p-1.5 text-white/60 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#171717] p-4 space-y-2 text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-white/50">REFERENCE</span>
                  <span className="text-[#9ee04a] font-bold">{receiptModal.reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/50">STATUS</span>
                  <span>{receiptModal.status}</span>
                </div>
                {receiptModal.eventTitle && (
                  <div className="flex justify-between">
                    <span className="text-white/50">EVENT</span>
                    <span className="text-right">{receiptModal.eventTitle}</span>
                  </div>
                )}
                {receiptModal.buyerEmail && (
                  <div className="flex justify-between">
                    <span className="text-white/50">BUYER</span>
                    <span>{receiptModal.buyerEmail}</span>
                  </div>
                )}
                {receiptModal.paidAt && (
                  <div className="flex justify-between">
                    <span className="text-white/50">PAID AT</span>
                    <span>{new Date(receiptModal.paidAt).toLocaleString()}</span>
                  </div>
                )}

                {receiptModal.items && receiptModal.items.length > 0 && (
                  <div className="border-t border-white/10 pt-2 space-y-1.5">
                    {receiptModal.items.map((line, i) => (
                      <div key={i} className="flex justify-between text-white/80">
                        <span>
                          {line.quantity}x {line.tierName || line.ticketTypeName || "Ticket"}
                        </span>
                        <span>
                          {formatNairaFromMinor(line.unitPriceMinor * line.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-white/10 pt-2 flex justify-between text-sm font-extrabold text-white">
                  <span>TOTAL PAID</span>
                  <span className="text-[#9ee04a]">
                    {formatNairaFromMinor(receiptModal.totalMinor || 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Virtual Event Online Access Modal */}
        {onlineModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold">Virtual Event Access</h3>
                <button
                  type="button"
                  onClick={() => setOnlineModal(null)}
                  className="rounded-lg p-1.5 text-white/60 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-sm font-bold text-[#9ee04a]">{onlineModal.title}</p>

              {onlineModal.access.passcode && (
                <p className="text-xs font-mono text-white/80">
                  Passcode: <strong>{onlineModal.access.passcode}</strong>
                </p>
              )}
              {onlineModal.access.instructions && (
                <p className="text-xs text-white/70">{onlineModal.access.instructions}</p>
              )}

              {onlineModal.access.joinUrl ||
              onlineModal.access.meetingUrl ||
              onlineModal.access.url ? (
                <a
                  href={
                    onlineModal.access.joinUrl ||
                    onlineModal.access.meetingUrl ||
                    onlineModal.access.url
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Join Stream Now</span>
                </a>
              ) : (
                <p className="text-xs font-mono text-white/60">
                  The host has not published the virtual meeting link yet. Check back closer to start time.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
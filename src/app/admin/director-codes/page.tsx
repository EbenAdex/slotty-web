"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Percent,
  Plus,
  Power,
  RefreshCw,
  Sliders,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  activateAdminDirectorCode,
  createAdminDirector,
  createAdminDirectorCode,
  deactivateAdminDirectorCode,
  DIRECTOR_FEE_BPS,
  formatBpsPercent,
  formatMinorCurrency,
  generateDirectorCodeCandidate,
  getAdminDirectorAttributions,
  getAdminDirectorCodes,
  getAdminDirectors,
  getAdminNotifications,
  getDirectorCodeErrorMessage,
  markAdminNotificationRead,
  MAX_ACTIVE_DIRECTORS,
  normalizeDirectorCode,
  resolveDirectorCodeStatus,
  STANDARD_FEE_BPS,
  updateAdminDirector,
  updateAdminDirectorCode,
} from "@/lib/director-codes";
import type {
  AdminNotificationRecord,
  DirectorAttributionEventType,
  DirectorAttributionRecord,
  DirectorCodePurpose,
  DirectorCodeRecord,
  DirectorCodeStatus,
  DirectorProfile,
} from "@/types/director-codes";

function toDateTimeLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function fromDateTimeLocalInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "No limit";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function purposeLabel(purpose: DirectorCodePurpose): string {
  switch (purpose) {
    case "REGISTRATION":
      return "Signup Only";
    case "CHECKOUT_FEE":
      return "Checkout Fee (5%→3%)";
    case "BOTH":
      return "Signup + Checkout";
  }
}

function eventTypeLabel(eventType: DirectorAttributionEventType): string {
  switch (eventType) {
    case "SIGNUP":
      return "Signup";
    case "HOST_ONBOARD":
      return "Host Onboard";
    case "CHECKOUT":
      return "Checkout";
  }
}

const STATUS_BADGE: Record<DirectorCodeStatus, string> = {
  LIVE: "border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]",
  ACTIVE: "border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]",
  PAUSED: "border-white/20 bg-white/10 text-white/70",
  SCHEDULED: "border-sky-400/40 bg-sky-500/15 text-sky-300",
  EXPIRED: "border-amber-400/40 bg-amber-500/15 text-amber-300",
  EXHAUSTED: "border-red-400/40 bg-red-500/15 text-red-300",
};

type AdminTab = "codes" | "directors" | "attributions" | "notifications";

export default function AdminDirectorCodesPage() {
  const [directors, setDirectors] = useState<DirectorProfile[]>([]);
  const [codes, setCodes] = useState<DirectorCodeRecord[]>([]);
  const [attributions, setAttributions] = useState<DirectorAttributionRecord[]>(
    []
  );
  const [notifications, setNotifications] = useState<AdminNotificationRecord[]>(
    []
  );

  const [tab, setTab] = useState<AdminTab>("codes");
  const [directorFilter, setDirectorFilter] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState<
    "" | DirectorAttributionEventType
  >("");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Add Director modal
  const [showAddDirector, setShowAddDirector] = useState(false);
  const [dirName, setDirName] = useState("");
  const [dirEmail, setDirEmail] = useState("");
  const [dirPhone, setDirPhone] = useState("");
  const [dirUserId, setDirUserId] = useState("");

  // Create Code modal
  const [showCreateCode, setShowCreateCode] = useState(false);
  const [createDirectorId, setCreateDirectorId] = useState("");
  const [createCode, setCreateCode] = useState("");
  const [createPurpose, setCreatePurpose] =
    useState<DirectorCodePurpose>("BOTH");
  const [createStandardPct, setCreateStandardPct] = useState("5");
  const [createDiscountPct, setCreateDiscountPct] = useState("3");
  const [createStartsAt, setCreateStartsAt] = useState("");
  const [createExpiresAt, setCreateExpiresAt] = useState("");
  const [createMaxUses, setCreateMaxUses] = useState("");
  const [createActiveNow, setCreateActiveNow] = useState(false);
  const [createLabel, setCreateLabel] = useState("");

  // Edit Code modal
  const [editTarget, setEditTarget] = useState<DirectorCodeRecord | null>(null);
  const [editCodeStr, setEditCodeStr] = useState("");
  const [editPurpose, setEditPurpose] = useState<DirectorCodePurpose>("BOTH");
  const [editStandardPct, setEditStandardPct] = useState("5");
  const [editDiscountPct, setEditDiscountPct] = useState("3");
  const [editStartsAt, setEditStartsAt] = useState("");
  const [editExpiresAt, setEditExpiresAt] = useState("");
  const [editMaxUses, setEditMaxUses] = useState("");
  const [editLabel, setEditLabel] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setBannerErr(null);
    try {
      const [dirList, codeList, attrList, notifList] = await Promise.all([
        getAdminDirectors(),
        getAdminDirectorCodes(),
        getAdminDirectorAttributions({ limit: 50, order: "desc" }),
        getAdminNotifications({ limit: 50, order: "desc" }),
      ]);
      setDirectors(dirList);
      setCodes(codeList);
      setAttributions(attrList);
      setNotifications(notifList);
      setCreateDirectorId((prev) => prev || dirList[0]?.id || "");
    } catch (err: unknown) {
      setBannerErr(
        getDirectorCodeErrorMessage(err, "Failed to load director code data.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const directorNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of directors) map.set(d.id, d.name);
    return map;
  }, [directors]);

  const metrics = useMemo(() => {
    const activeDirectors = directors.filter((d) => d.isActive !== false).length;
    const liveCodes = codes.filter(
      (c) => resolveDirectorCodeStatus(c) === "LIVE"
    ).length;
    const totalSavingsMinor = attributions.reduce(
      (sum, a) => sum + (a.savingsMinor ?? 0),
      0
    );
    const unreadNotifs = notifications.filter(
      (n) => !(n.read ?? n.isRead ?? Boolean(n.readAt))
    ).length;
    return { activeDirectors, liveCodes, totalSavingsMinor, unreadNotifs };
  }, [directors, codes, attributions, notifications]);

  const filteredCodes = useMemo(
    () =>
      directorFilter
        ? codes.filter((c) => c.directorId === directorFilter)
        : codes,
    [codes, directorFilter]
  );

  const filteredAttributions = useMemo(
    () =>
      attributions.filter((a) => {
        if (directorFilter && a.directorId !== directorFilter) return false;
        if (eventTypeFilter && a.eventType !== eventTypeFilter) return false;
        return true;
      }),
    [attributions, directorFilter, eventTypeFilter]
  );

  const filteredNotifications = useMemo(
    () =>
      unreadOnly
        ? notifications.filter((n) => !(n.read ?? n.isRead ?? Boolean(n.readAt)))
        : notifications,
    [notifications, unreadOnly]
  );

  function openEditModal(record: DirectorCodeRecord) {
    setEditTarget(record);
    setEditCodeStr(record.code);
    setEditPurpose(record.purpose);
    setEditStandardPct(String(record.standardFeeBps / 100));
    setEditDiscountPct(String(record.discountedFeeBps / 100));
    setEditStartsAt(toDateTimeLocalInput(record.startsAt));
    setEditExpiresAt(toDateTimeLocalInput(record.expiresAt));
    setEditMaxUses(
      record.maxUses === null || record.maxUses === undefined
        ? ""
        : String(record.maxUses)
    );
    setEditLabel(record.label ?? "");
  }

  async function handleCopy(record: DirectorCodeRecord) {
    try {
      await navigator.clipboard.writeText(record.code);
      setCopiedId(record.id);
      setTimeout(() => setCopiedId((id) => (id === record.id ? null : id)), 1500);
    } catch {
      setBannerErr("Could not copy code.");
    }
  }

  async function handleCreateDirector(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirName.trim()) {
      setBannerErr("Director name is required.");
      return;
    }
    setBusyId("create-dir");
    setBannerErr(null);
    setBannerMsg(null);
    try {
      await createAdminDirector({
        name: dirName.trim(),
        email: dirEmail.trim() || undefined,
        phone: dirPhone.trim() || undefined,
        userId: dirUserId.trim() || undefined,
      });
      setBannerMsg(`Added director ${dirName.trim()}.`);
      setShowAddDirector(false);
      setDirName("");
      setDirEmail("");
      setDirPhone("");
      setDirUserId("");
      await loadAll();
    } catch (err: unknown) {
      setBannerErr(
        getDirectorCodeErrorMessage(err, "Failed to add director.")
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleDirector(director: DirectorProfile) {
    const nextActive = director.isActive === false;
    setBusyId(`dir-${director.id}`);
    setBannerErr(null);
    setBannerMsg(null);
    try {
      await updateAdminDirector(director.id, { isActive: nextActive });
      setBannerMsg(
        nextActive
          ? `${director.name} reactivated.`
          : `${director.name} deactivated. All their codes are paused and one slot is freed.`
      );
      await loadAll();
    } catch (err: unknown) {
      setBannerErr(
        getDirectorCodeErrorMessage(err, "Failed to update director.")
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleCode(record: DirectorCodeRecord) {
    setBusyId(record.id);
    setBannerErr(null);
    setBannerMsg(null);
    try {
      if (record.isActive) {
        await deactivateAdminDirectorCode(record.id, {
          note: "Paused by admin",
        });
        setBannerMsg(
          `${record.code} paused. Past attributions remain permanently recorded.`
        );
      } else {
        await activateAdminDirectorCode(record.id, {
          note: "Activated by admin on director request",
        });
        setBannerMsg(`${record.code} activated.`);
      }
      await loadAll();
    } catch (err: unknown) {
      setBannerErr(
        getDirectorCodeErrorMessage(err, "Failed to toggle code status.")
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const normalized = normalizeDirectorCode(createCode);
    const stdBps = Math.round(Number(createStandardPct) * 100);
    const discBps = Math.round(Number(createDiscountPct) * 100);
    const parsedMax = createMaxUses.trim() ? Number(createMaxUses) : null;

    if (!createDirectorId) {
      setBannerErr("Select a director.");
      return;
    }
    if (normalized.length < 3 || normalized.length > 32) {
      setBannerErr("Code must be 3–32 characters (letters, digits, - or _).");
      return;
    }
    if (
      Number.isNaN(stdBps) ||
      Number.isNaN(discBps) ||
      discBps < 0 ||
      discBps > stdBps
    ) {
      setBannerErr("Discounted fee must be between 0% and the standard fee.");
      return;
    }
    if (parsedMax !== null && (!Number.isInteger(parsedMax) || parsedMax < 1)) {
      setBannerErr("Max uses must be a whole number >= 1.");
      return;
    }

    const startsIso = fromDateTimeLocalInput(createStartsAt);
    setBusyId("create-code");
    setBannerErr(null);
    setBannerMsg(null);
    try {
      await createAdminDirectorCode({
        directorId: createDirectorId,
        code: normalized,
        purpose: createPurpose,
        isActive: createActiveNow,
        ...(startsIso ? { startsAt: startsIso } : {}),
        expiresAt: fromDateTimeLocalInput(createExpiresAt),
        maxUses: parsedMax,
        standardFeeBps: stdBps || STANDARD_FEE_BPS,
        discountedFeeBps: discBps,
        label: createLabel.trim() || undefined,
      });
      setBannerMsg(
        createActiveNow
          ? `Created & activated ${normalized}.`
          : `Created ${normalized} (paused until activation request).`
      );
      setShowCreateCode(false);
      setCreateCode("");
      setCreateStartsAt("");
      setCreateExpiresAt("");
      setCreateMaxUses("");
      setCreateActiveNow(false);
      setCreateLabel("");
      await loadAll();
    } catch (err: unknown) {
      setBannerErr(
        getDirectorCodeErrorMessage(err, "Failed to create director code.")
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleEditCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editTarget) return;

    const stdBps = Math.round(Number(editStandardPct) * 100);
    const discBps = Math.round(Number(editDiscountPct) * 100);
    const parsedMax = editMaxUses.trim() ? Number(editMaxUses) : null;
    const normalizedCode = normalizeDirectorCode(editCodeStr);

    if (editTarget.usedCount === 0 && (normalizedCode.length < 3 || normalizedCode.length > 32)) {
      setBannerErr("Code must be 3–32 characters.");
      return;
    }
    if (
      Number.isNaN(stdBps) ||
      Number.isNaN(discBps) ||
      discBps < 0 ||
      discBps > stdBps
    ) {
      setBannerErr("Discounted fee must be between 0% and the standard fee.");
      return;
    }
    if (parsedMax !== null && (!Number.isInteger(parsedMax) || parsedMax < 1)) {
      setBannerErr("Max uses must be a whole number >= 1.");
      return;
    }

    const startsIso = fromDateTimeLocalInput(editStartsAt);
    setBusyId(`edit-${editTarget.id}`);
    setBannerErr(null);
    setBannerMsg(null);
    try {
      await updateAdminDirectorCode(editTarget.id, {
        ...(editTarget.usedCount === 0 && normalizedCode !== editTarget.code
          ? { code: normalizedCode }
          : {}),
        purpose: editPurpose,
        standardFeeBps: stdBps,
        discountedFeeBps: discBps,
        ...(startsIso ? { startsAt: startsIso } : {}),
        expiresAt: fromDateTimeLocalInput(editExpiresAt),
        maxUses: parsedMax,
        label: editLabel.trim() || null,
      });
      setBannerMsg(`Updated ${editTarget.code}.`);
      setEditTarget(null);
      await loadAll();
    } catch (err: unknown) {
      setBannerErr(
        getDirectorCodeErrorMessage(err, "Failed to update director code.")
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkRead(id: string) {
    setBusyId(`notif-${id}`);
    setBannerErr(null);
    try {
      await markAdminNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, read: true, isRead: true, readAt: new Date().toISOString() }
            : n
        )
      );
    } catch (err: unknown) {
      setBannerErr(
        getDirectorCodeErrorMessage(err, "Failed to mark notification as read.")
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#9ee04a]">
            Exclusive Governance • Max {MAX_ACTIVE_DIRECTORS} Active Directors
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-white">
            Director Codes & Attribution
          </h1>
          <p className="mt-1 text-sm text-white/60">
            Admin activates or pauses codes on director request. Signup &amp;
            host onboard codes attribute accounts permanently; checkout codes
            cut Slotty&apos;s fee from 5% to 3%.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowAddDirector(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#9ee04a] hover:bg-[#9ee04a]/20"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Director
          </button>
          <button
            type="button"
            onClick={() => {
              const firstDir = directors.find((d) => d.isActive !== false) ?? directors[0];
              if (firstDir && !createCode) {
                setCreateDirectorId(firstDir.id);
                setCreateCode(generateDirectorCodeCandidate(firstDir.name));
              }
              setShowCreateCode(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-black hover:bg-[#b0eb63]"
          >
            <Plus className="h-4 w-4" />
            New Code
          </button>
        </div>
      </div>

      {bannerErr && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-sm text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{bannerErr}</span>
        </div>
      )}

      {bannerMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-[#9ee04a]/35 bg-[#9ee04a]/10 p-3.5 text-sm text-[#d6f5ab]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9ee04a]" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* Metrics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2 text-xs text-white/55">
            <Users className="h-3.5 w-3.5 text-[#9ee04a]" />
            Active Directors
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-white">
            {metrics.activeDirectors} / {MAX_ACTIVE_DIRECTORS}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2 text-xs text-white/55">
            <KeyRound className="h-3.5 w-3.5 text-[#9ee04a]" />
            Live Codes
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-[#9ee04a]">
            {metrics.liveCodes}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2 text-xs text-white/55">
            <Bell className="h-3.5 w-3.5 text-[#9ee04a]" />
            Unread Alerts
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-white">
            {metrics.unreadNotifs}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2 text-xs text-white/55">
            <Percent className="h-3.5 w-3.5 text-[#9ee04a]" />
            Checkout Savings Logged
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-[#9ee04a]">
            {formatMinorCurrency(metrics.totalSavingsMinor)}
          </p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {(
            [
              ["codes", `Codes (${codes.length})`],
              ["directors", `Directors (${directors.length})`],
              ["attributions", `Attributions (${attributions.length})`],
              ["notifications", `Notifications (${metrics.unreadNotifs})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                tab === key
                  ? "bg-[#9ee04a] text-black"
                  : "text-white/65 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(tab === "codes" || tab === "attributions") && (
            <select
              value={directorFilter}
              onChange={(e) => setDirectorFilter(e.target.value)}
              aria-label="Filter by director"
              className="rounded-xl border border-white/15 bg-[#0b0b0b] px-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
            >
              <option value="">All Directors</option>
              {directors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          {tab === "attributions" && (
            <select
              value={eventTypeFilter}
              onChange={(e) =>
                setEventTypeFilter(
                  e.target.value as "" | DirectorAttributionEventType
                )
              }
              aria-label="Filter by event type"
              className="rounded-xl border border-white/15 bg-[#0b0b0b] px-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
            >
              <option value="">All Types</option>
              <option value="SIGNUP">Signup</option>
              <option value="HOST_ONBOARD">Host Onboard</option>
              <option value="CHECKOUT">Checkout</option>
            </select>
          )}

          {tab === "notifications" && (
            <label className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-xs text-white/80">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
                className="accent-[#9ee04a]"
              />
              Unread only
            </label>
          )}
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02] py-16 text-sm text-white/60">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#9ee04a]" />
          Loading director data...
        </div>
      ) : tab === "codes" ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-white/10 font-mono text-[11px] uppercase tracking-wider text-white/50">
              <tr>
                <th className="px-4 py-3">Director &amp; Code</th>
                <th className="px-4 py-3">Scope / Fee</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3">Uses</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredCodes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-white/50">
                    No director codes yet.
                  </td>
                </tr>
              ) : (
                filteredCodes.map((record) => {
                  const status = resolveDirectorCodeStatus(record);
                  const isBusy = busyId === record.id;
                  const dirName =
                    record.directorName ??
                    directorNameById.get(record.directorId) ??
                    record.directorId;
                  return (
                    <tr key={record.id} className="align-top hover:bg-white/[0.02]">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-white">{dirName}</p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <code className="rounded bg-black/60 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-[#9ee04a]">
                            {record.code}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopy(record)}
                            aria-label={`Copy ${record.code}`}
                            className="rounded p-1 text-white/45 hover:bg-white/10 hover:text-white"
                          >
                            {copiedId === record.id ? (
                              <Check className="h-3.5 w-3.5 text-[#9ee04a]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        {record.label && (
                          <p className="mt-1 text-xs text-white/45">
                            {record.label}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-white/85">
                          {purposeLabel(record.purpose)}
                        </p>
                        <p className="mt-1 font-mono text-[#9ee04a]">
                          {formatBpsPercent(record.standardFeeBps)} →{" "}
                          {formatBpsPercent(record.discountedFeeBps)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${STATUS_BADGE[status]}`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-white/65">
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3 shrink-0 text-white/40" />
                          <span>From: {formatDateTime(record.startsAt)}</span>
                        </div>
                        <p className="mt-1 pl-4">
                          Until: {formatDateTime(record.expiresAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-white/85">
                        {record.usedCount}
                        {record.maxUses !== null && record.maxUses !== undefined
                          ? ` / ${record.maxUses}`
                          : " / ∞"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleCode(record)}
                            disabled={isBusy}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide disabled:opacity-50 ${
                              record.isActive
                                ? "border border-white/15 bg-white/5 text-white hover:bg-white/10"
                                : "bg-[#9ee04a] text-black hover:bg-[#b0eb63]"
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Power className="h-3 w-3" />
                            )}
                            {record.isActive ? "Pause" : "Activate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(record)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/10 disabled:opacity-50"
                          >
                            <Sliders className="h-3 w-3" />
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : tab === "directors" ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-white/10 font-mono text-[11px] uppercase tracking-wider text-white/50">
              <tr>
                <th className="px-4 py-3">Director</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Codes</th>
                <th className="px-4 py-3">Attributions</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {directors.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-white/50">
                    No directors added yet. Add up to {MAX_ACTIVE_DIRECTORS}.
                  </td>
                </tr>
              ) : (
                directors.map((d) => {
                  const active = d.isActive !== false;
                  return (
                    <tr key={d.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-white">{d.name}</p>
                        <p className="text-xs text-white/50">
                          {[d.email, d.phone].filter(Boolean).join(" • ") ||
                            "No contact info"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${
                            active
                              ? STATUS_BADGE.LIVE
                              : STATUS_BADGE.PAUSED
                          }`}
                        >
                          {active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-white/80">
                        {d.activeCodesCount ?? d.liveCodesCount ?? 0} live /{" "}
                        {d.codesCount ?? 0} total
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-white/80">
                        {d.totalAttributions ?? 0}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleDirector(d)}
                          disabled={busyId === `dir-${d.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                        >
                          {busyId === `dir-${d.id}` && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          {active ? "Deactivate" : "Reactivate"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : tab === "attributions" ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-white/10 font-mono text-[11px] uppercase tracking-wider text-white/50">
              <tr>
                <th className="px-4 py-3">Attribution</th>
                <th className="px-4 py-3">Director &amp; Code</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Fee Impact</th>
                <th className="px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredAttributions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-white/50">
                    No attributions recorded yet.
                  </td>
                </tr>
              ) : (
                filteredAttributions.map((item) => {
                  const dirName =
                    item.directorName ??
                    directorNameById.get(item.directorId) ??
                    item.directorId;
                  const codeUsed = item.codeUsed ?? item.code ?? "";
                  return (
                    <tr key={item.id} className="align-top hover:bg-white/[0.02]">
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-white">
                          {item.message ||
                            item.hostName ||
                            item.userName ||
                            item.userEmail ||
                            item.orderReference ||
                            "Director attribution"}
                        </p>
                        <p className="mt-0.5 text-xs text-white/50">
                          {[item.userEmail, item.orderReference]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-semibold text-white/90">{dirName}</p>
                        {codeUsed && (
                          <code className="mt-0.5 inline-block rounded bg-black/60 px-1.5 py-0.5 font-mono text-[11px] text-[#9ee04a]">
                            {codeUsed}
                          </code>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] uppercase text-white/75">
                        {eventTypeLabel(item.eventType)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#9ee04a]">
                        {typeof item.savingsMinor === "number" &&
                        item.savingsMinor > 0
                          ? `-${formatMinorCurrency(
                              item.savingsMinor,
                              item.currency ?? "NGN"
                            )}`
                          : "Attribution only"}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-white/60">
                        {formatDateTime(item.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredNotifications.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] py-12 text-center text-sm text-white/50">
              No notifications to show.
            </div>
          ) : (
            filteredNotifications.map((n) => {
              const isRead = n.read ?? n.isRead ?? Boolean(n.readAt);
              return (
                <div
                  key={n.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 ${
                    isRead
                      ? "border-white/10 bg-white/[0.02]"
                      : "border-[#9ee04a]/35 bg-[#9ee04a]/[0.06]"
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white">
                      {n.title || n.message || n.type || "Admin notification"}
                    </p>
                    {(n.body || (n.title && n.message)) && (
                      <p className="text-xs text-white/70">
                        {n.body || n.message}
                      </p>
                    )}
                    <p className="font-mono text-[11px] text-white/45">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                  {!isRead && (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(n.id)}
                      disabled={busyId === `notif-${n.id}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#9ee04a]/40 bg-[#9ee04a]/10 px-3 py-1.5 text-xs font-semibold text-[#9ee04a] hover:bg-[#9ee04a]/20 disabled:opacity-50"
                    >
                      {busyId === `notif-${n.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                      Mark read
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add Director Modal */}
      {showAddDirector && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleCreateDirector(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#0f0f0f] p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                Add Director (max {MAX_ACTIVE_DIRECTORS} active)
              </h2>
              <button
                type="button"
                onClick={() => setShowAddDirector(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={dirName}
                  onChange={(e) => setDirName(e.target.value)}
                  required
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={dirEmail}
                  onChange={(e) => setDirEmail(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Phone (optional)
                </label>
                <input
                  type="tel"
                  value={dirPhone}
                  onChange={(e) => setDirPhone(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Slotty User ID (optional)
                </label>
                <input
                  type="text"
                  value={dirUserId}
                  onChange={(e) => setDirUserId(e.target.value)}
                  placeholder="Prevents self-use if linked"
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-xs text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddDirector(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white/75 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create-dir"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-black hover:bg-[#b0eb63] disabled:opacity-50"
              >
                {busyId === "create-dir" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Save Director
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Code Modal */}
      {showCreateCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleCreateCode(e)}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-white/15 bg-[#0f0f0f] p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                Create Director Code
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateCode(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Director *
                </label>
                <select
                  value={createDirectorId}
                  onChange={(e) => setCreateDirectorId(e.target.value)}
                  required
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                >
                  <option value="">Select director...</option>
                  {directors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {d.isActive === false ? " (inactive)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Code (3–32 chars) *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={createCode}
                    onChange={(e) =>
                      setCreateCode(normalizeDirectorCode(e.target.value))
                    }
                    placeholder="ADE-2027"
                    maxLength={32}
                    required
                    className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-sm uppercase tracking-wider text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const d = directors.find(
                        (item) => item.id === createDirectorId
                      );
                      setCreateCode(
                        generateDirectorCodeCandidate(d?.name ?? "DIR")
                      );
                    }}
                    className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Generate
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Purpose *
                </label>
                <select
                  value={createPurpose}
                  onChange={(e) =>
                    setCreatePurpose(e.target.value as DirectorCodePurpose)
                  }
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                >
                  <option value="BOTH">Signup + Checkout Fee</option>
                  <option value="REGISTRATION">Signup Only</option>
                  <option value="CHECKOUT_FEE">Checkout Fee Only</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Max Uses (blank = ∞)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={createMaxUses}
                  onChange={(e) => setCreateMaxUses(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Standard Fee (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={createStandardPct}
                  onChange={(e) => setCreateStandardPct(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Discounted Fee (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={createDiscountPct}
                  onChange={(e) => setCreateDiscountPct(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Starts At (default: now)
                </label>
                <input
                  type="datetime-local"
                  value={createStartsAt}
                  onChange={(e) => setCreateStartsAt(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Expires At (blank = never)
                </label>
                <input
                  type="datetime-local"
                  value={createExpiresAt}
                  onChange={(e) => setCreateExpiresAt(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Label (optional)
                </label>
                <input
                  type="text"
                  value={createLabel}
                  onChange={(e) => setCreateLabel(e.target.value)}
                  placeholder="e.g. Detty December campaign"
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-white/80 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={createActiveNow}
                  onChange={(e) => setCreateActiveNow(e.target.checked)}
                  className="accent-[#9ee04a]"
                />
                Activate immediately (default is paused until activated)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateCode(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white/75 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create-code"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-black hover:bg-[#b0eb63] disabled:opacity-50"
              >
                {busyId === "create-code" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Save Code
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Code Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleEditCode(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#0f0f0f] p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Edit {editTarget.code}
                </h2>
                <p className="text-xs text-white/55">
                  {editTarget.directorName ??
                    directorNameById.get(editTarget.directorId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {editTarget.usedCount === 0 && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-white/70">
                    Code (editable while unused)
                  </label>
                  <input
                    type="text"
                    value={editCodeStr}
                    onChange={(e) =>
                      setEditCodeStr(normalizeDirectorCode(e.target.value))
                    }
                    maxLength={32}
                    className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-sm uppercase tracking-wider text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Purpose
                </label>
                <select
                  value={editPurpose}
                  onChange={(e) =>
                    setEditPurpose(e.target.value as DirectorCodePurpose)
                  }
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                >
                  <option value="BOTH">Signup + Checkout Fee</option>
                  <option value="REGISTRATION">Signup Only</option>
                  <option value="CHECKOUT_FEE">Checkout Fee Only</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Standard Fee (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={editStandardPct}
                  onChange={(e) => setEditStandardPct(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Discounted Fee (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={editDiscountPct}
                  onChange={(e) => setEditDiscountPct(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-white/40">
                  Default: {formatBpsPercent(DIRECTOR_FEE_BPS)}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Starts At
                </label>
                <input
                  type="datetime-local"
                  value={editStartsAt}
                  onChange={(e) => setEditStartsAt(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Expires At
                </label>
                <input
                  type="datetime-local"
                  value={editExpiresAt}
                  onChange={(e) => setEditExpiresAt(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Max Uses (blank = ∞)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={editMaxUses}
                  onChange={(e) => setEditMaxUses(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white/70">
                  Label
                </label>
                <input
                  type="text"
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white/75 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === `edit-${editTarget.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-black hover:bg-[#b0eb63] disabled:opacity-50"
              >
                {busyId === `edit-${editTarget.id}` && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Sliders,
  Tag,
  MapPin,
  Image as ImageIcon,
  Save,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  getAdminSettings,
  patchAdminFeeSettings,
  patchAdminPayoutSettings,
  patchAdminHostLimitSettings,
  patchAdminModerationSettings,
  patchAdminRefundSettings,
  patchAdminCheckoutSettings,
  getAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  deleteAdminCategory,
  getAdminCities,
  createAdminCity,
  updateAdminCity,
  getAdminBanners,
  createAdminBanner,
  updateAdminBanner,
  deleteAdminBanner,
} from "@/lib/slotty-admin-api";

interface CategoryItem {
  id: string;
  name: string;
  slug?: string;
  isActive?: boolean;
}

interface CityItem {
  id: string;
  name: string;
  state?: string;
  isActive?: boolean;
}

interface BannerItem {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl: string;
  ctaLabel?: string;
  ctaUrl?: string;
  isActive?: boolean;
}

function toList<T>(res: unknown, key: string): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj[key])) return obj[key] as T[];
  }
  return [];
}

export default function AdminPlatformSettingsAndCmsPage() {
  const [tab, setTab] = useState<"policies" | "categories" | "cities" | "banners">(
    "policies"
  );
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Policy states
  const [feePercent, setFeePercent] = useState("5");
  const [feeFlatNaira, setFeeFlatNaira] = useState("0");
  const [feeBearer, setFeeBearer] = useState("HOST");
  const [usesLegacyWhoPays, setUsesLegacyWhoPays] = useState(false);
  const [buyerPaysProcessingFee, setBuyerPaysProcessingFee] = useState(true);
  const [chargeFreeEvents, setChargeFreeEvents] = useState(false);

  const [payoutHoldHours, setPayoutHoldHours] = useState("24");
  const [allowEarlyPayout, setAllowEarlyPayout] = useState(false);
  const [instantSettlementEnabled, setInstantSettlementEnabled] = useState(false);

  const [unverifiedCap, setUnverifiedCap] = useState("200");
  const [verifiedCap, setVerifiedCap] = useState("5000");

  const [requirePrePublishReview, setRequirePrePublishReview] = useState(true);

  const [largeRefundThresholdNaira, setLargeRefundThresholdNaira] = useState("100000");
  const [autoApproveHostConfirmed, setAutoApproveHostConfirmed] = useState(true);

  const [maxTicketsPerOrder, setMaxTicketsPerOrder] = useState("10");
  const [reservationTtlMinutes, setReservationTtlMinutes] = useState("15");

  // CMS states
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [newCatName, setNewCatName] = useState("");

  const [cities, setCities] = useState<CityItem[]>([]);
  const [newCityName, setNewCityName] = useState("");
  const [newCityState, setNewCityState] = useState("");

  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [newBannerTitle, setNewBannerTitle] = useState("");
  const [newBannerSubtitle, setNewBannerSubtitle] = useState("");
  const [newBannerImage, setNewBannerImage] = useState("");
  const [newBannerCtaLabel, setNewBannerCtaLabel] = useState("Explore Events");
  const [newBannerCtaUrl, setNewBannerCtaUrl] = useState("/events");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, catsRes, citiesRes, bannersRes] = await Promise.all([
        getAdminSettings().catch(() => ({} as Record<string, unknown>)),
        getAdminCategories().catch(() => []),
        getAdminCities().catch(() => []),
        getAdminBanners().catch(() => []),
      ]);

      const s = settingsRes as Record<string, Record<string, unknown>>;
      if (s?.fees) {
        if (s.fees.percentage !== undefined) setFeePercent(String(s.fees.percentage));
        if (s.fees.flatMinor !== undefined)
          setFeeFlatNaira(String(Number(s.fees.flatMinor) / 100));

        const hasLegacyWhoPays =
          "whoPays" in s.fees && !("defaultFeeBearer" in s.fees);
        setUsesLegacyWhoPays(hasLegacyWhoPays);

        const bearer =
          typeof s.fees.defaultFeeBearer === "string"
            ? s.fees.defaultFeeBearer
            : typeof s.fees.whoPays === "string"
            ? s.fees.whoPays
            : undefined;
        if (bearer) setFeeBearer(bearer);

        if (typeof s.fees.buyerPaysProcessingFee === "boolean")
          setBuyerPaysProcessingFee(s.fees.buyerPaysProcessingFee);
        if (typeof s.fees.freeEventsCharged === "boolean")
          setChargeFreeEvents(s.fees.freeEventsCharged);
      }

      if (s?.payouts) {
        if (s.payouts.holdHours !== undefined)
          setPayoutHoldHours(String(s.payouts.holdHours));
        if (typeof s.payouts.earlyPayoutEnabled === "boolean")
          setAllowEarlyPayout(s.payouts.earlyPayoutEnabled);
        if (typeof s.payouts.instantSettlementEnabled === "boolean")
          setInstantSettlementEnabled(s.payouts.instantSettlementEnabled);
      }

      if (s?.hostLimits) {
        if (s.hostLimits.unverifiedMaxCapacity !== undefined)
          setUnverifiedCap(String(s.hostLimits.unverifiedMaxCapacity));
        if (s.hostLimits.verifiedMaxCapacity !== undefined)
          setVerifiedCap(String(s.hostLimits.verifiedMaxCapacity));
      }

      if (s?.moderation && typeof s.moderation.reviewBeforePublish === "boolean") {
        setRequirePrePublishReview(s.moderation.reviewBeforePublish);
      }

      if (s?.refunds) {
        if (s.refunds.secondApprovalThresholdMinor !== undefined) {
          setLargeRefundThresholdNaira(
            String(Number(s.refunds.secondApprovalThresholdMinor) / 100)
          );
        }
        if (typeof s.refunds.autoApproveHostConfirmed === "boolean") {
          setAutoApproveHostConfirmed(s.refunds.autoApproveHostConfirmed);
        }
      }

      if (s?.checkout) {
        if (s.checkout.maxTicketsPerOrder !== undefined)
          setMaxTicketsPerOrder(String(s.checkout.maxTicketsPerOrder));
        if (s.checkout.reservationMinutes !== undefined)
          setReservationTtlMinutes(String(s.checkout.reservationMinutes));
      }

      setCategories(toList<CategoryItem>(catsRes, "categories"));
      setCities(toList<CityItem>(citiesRes, "cities"));
      setBanners(toList<BannerItem>(bannersRes, "banners"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (key: string, fn: () => Promise<unknown>, okMsg: string) => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(key);
    try {
      await fn();
      setBannerMsg(okMsg);
      await loadAll();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Operation failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          Platform Configuration & Catalog CMS
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">
          Fees, Policies & Discovery CMS
        </h1>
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

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {(
          [
            { key: "policies", label: "Platform Policies", icon: Sliders },
            { key: "categories", label: `Categories (${categories.length})`, icon: Tag },
            { key: "cities", label: `Cities (${cities.length})`, icon: MapPin },
            {
              key: "banners",
              label: `Homepage Banners (${banners.length})`,
              icon: ImageIcon,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-mono font-bold uppercase ${
                tab === item.key
                  ? "bg-[#9ee04a] text-black"
                  : "border border-white/10 bg-[#0f0f0f] text-white/70 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
          <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
          <span>Loading platform configuration...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: PLATFORM POLICIES */}
          {tab === "policies" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Fee Structure */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(
                    "fees",
                    () =>
                      patchAdminFeeSettings({
                        percentage: Number(feePercent),
                        flatMinor: Math.round(Number(feeFlatNaira) * 100),
                        ...(usesLegacyWhoPays
                          ? { whoPays: feeBearer }
                          : { defaultFeeBearer: feeBearer }),
                        buyerPaysProcessingFee,
                        freeEventsCharged: chargeFreeEvents,
                      }),
                    "Platform commission & fee rules saved."
                  );
                }}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold font-mono uppercase text-[#9ee04a]">
                  1. Ticket Commission & Fee Rules
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-white/65 mb-1">
                      Slotty Commission (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={feePercent}
                      onChange={(e) => setFeePercent(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-white/65 mb-1">
                      Flat Fee (₦)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={feeFlatNaira}
                      onChange={(e) => setFeeFlatNaira(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-white/65 mb-1">
                    Default Commission Bearer
                  </label>
                  <select
                    value={feeBearer}
                    onChange={(e) => setFeeBearer(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs font-mono text-white"
                  >
                    <option value="HOST">HOST (Deducted from Host Settlement)</option>
                    <option value="BUYER">BUYER (Added to Checkout Total)</option>
                    <option value="SPLIT">SPLIT (50/50 Host & Buyer)</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs font-mono text-white/75">
                  <input
                    type="checkbox"
                    checked={buyerPaysProcessingFee}
                    onChange={(e) => setBuyerPaysProcessingFee(e.target.checked)}
                    className="accent-[#9ee04a]"
                  />
                  <span>Pass Paystack payment processing fee to buyer</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-mono text-white/75">
                  <input
                    type="checkbox"
                    checked={chargeFreeEvents}
                    onChange={(e) => setChargeFreeEvents(e.target.checked)}
                    className="accent-[#9ee04a]"
                  />
                  <span>Apply flat fee on free tickets</span>
                </label>
                <button
                  type="submit"
                  disabled={busyKey === "fees"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Fee Rules</span>
                </button>
              </form>

              {/* Payout Schedule */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(
                    "payouts",
                    () =>
                      patchAdminPayoutSettings({
                        holdHours: Number(payoutHoldHours),
                        earlyPayoutEnabled: allowEarlyPayout,
                        instantSettlementEnabled,
                      }),
                    "Escrow & settlement payout policy saved."
                  );
                }}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold font-mono uppercase text-[#9ee04a]">
                  2. Escrow & Settlement Schedule
                </h2>
                <div>
                  <label className="block text-[11px] font-mono text-white/65 mb-1">
                    Post-Event Hold Window (Hours)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={payoutHoldHours}
                    onChange={(e) => setPayoutHoldHours(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-mono text-white/75">
                  <input
                    type="checkbox"
                    checked={allowEarlyPayout}
                    onChange={(e) => setAllowEarlyPayout(e.target.checked)}
                    className="accent-[#9ee04a]"
                  />
                  <span>Allow early escrow payouts for enabled hosts</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-mono text-indigo-300">
                  <input
                    type="checkbox"
                    checked={instantSettlementEnabled}
                    onChange={(e) => setInstantSettlementEnabled(e.target.checked)}
                    className="accent-indigo-400"
                  />
                  <span>Enable Paystack instant split settlement globally</span>
                </label>
                <button
                  type="submit"
                  disabled={busyKey === "payouts"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Payout Policy</span>
                </button>
              </form>

              {/* Default Host Capacity Caps */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(
                    "host-limits",
                    () =>
                      patchAdminHostLimitSettings({
                        unverifiedMaxCapacity: Number(unverifiedCap),
                        verifiedMaxCapacity: Number(verifiedCap),
                      }),
                    "Default host capacity limits updated."
                  );
                }}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold font-mono uppercase text-[#9ee04a]">
                  3. Default Host Capacity Caps
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-white/65 mb-1">
                      Unverified Host Cap
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={unverifiedCap}
                      onChange={(e) => setUnverifiedCap(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-white/65 mb-1">
                      Verified Host Cap
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={verifiedCap}
                      onChange={(e) => setVerifiedCap(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "host-limits"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Host Caps</span>
                </button>
              </form>

              {/* Moderation & Refund Policy */}
              <div className="space-y-5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      "moderation",
                      () =>
                        patchAdminModerationSettings({
                          reviewBeforePublish: requirePrePublishReview,
                        }),
                      "Event moderation policy saved."
                    );
                  }}
                  className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
                >
                  <h2 className="text-sm font-extrabold font-mono uppercase text-[#9ee04a]">
                    4. Event Publishing Moderation
                  </h2>
                  <label className="flex items-center gap-2 text-xs font-mono text-white/80">
                    <input
                      type="checkbox"
                      checked={requirePrePublishReview}
                      onChange={(e) => setRequirePrePublishReview(e.target.checked)}
                      className="accent-[#9ee04a]"
                    />
                    <span>Require admin approval before events go live</span>
                  </label>
                  <button
                    type="submit"
                    disabled={busyKey === "moderation"}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Moderation Policy</span>
                  </button>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      "refunds",
                      () =>
                        patchAdminRefundSettings({
                          secondApprovalThresholdMinor: Math.round(
                            Number(largeRefundThresholdNaira) * 100
                          ),
                          autoApproveHostConfirmed,
                        }),
                      "Refund approval policy saved."
                    );
                  }}
                  className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
                >
                  <h2 className="text-sm font-extrabold font-mono uppercase text-[#9ee04a]">
                    5. Refund Approval & Escrow Rules
                  </h2>
                  <div>
                    <label className="block text-[11px] font-mono text-white/65 mb-1">
                      Large Refund Second-Approval Threshold (₦)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={largeRefundThresholdNaira}
                      onChange={(e) => setLargeRefundThresholdNaira(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-mono text-white/80">
                    <input
                      type="checkbox"
                      checked={autoApproveHostConfirmed}
                      onChange={(e) => setAutoApproveHostConfirmed(e.target.checked)}
                      className="accent-[#9ee04a]"
                    />
                    <span>
                      Auto-approve host-confirmed buyer refunds covered by event escrow
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={busyKey === "refunds"}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Refund Policy</span>
                  </button>
                </form>
              </div>

              {/* Checkout Anti-Hoarding */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(
                    "checkout",
                    () =>
                      patchAdminCheckoutSettings({
                        maxTicketsPerOrder: Number(maxTicketsPerOrder),
                        reservationMinutes: Number(reservationTtlMinutes),
                      }),
                    "Checkout anti-hoarding limits saved."
                  );
                }}
                className="lg:col-span-2 rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold font-mono uppercase text-[#9ee04a]">
                  6. Checkout Anti-Hoarding Limits
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-white/65 mb-1">
                      Max Tickets Per Order
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={maxTicketsPerOrder}
                      onChange={(e) => setMaxTicketsPerOrder(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-white/65 mb-1">
                      Inventory Lock TTL (Minutes)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={reservationTtlMinutes}
                      onChange={(e) => setReservationTtlMinutes(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "checkout"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Checkout Limits</span>
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: CATEGORIES CMS */}
          {tab === "categories" && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newCatName.trim()) return;
                  runAction(
                    "create-cat",
                    async () => {
                      await createAdminCategory({ name: newCatName.trim() });
                      setNewCatName("");
                    },
                    "Category added."
                  );
                }}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 flex flex-wrap gap-3"
              >
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name (e.g. Afrobeats & Concerts)"
                  className="flex-1 min-w-[220px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busyKey === "create-cat"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Category</span>
                </button>
              </form>

              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] divide-y divide-white/10">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <span className="font-bold text-white">{cat.name}</span>{" "}
                      <span className="text-white/50">
                        ({cat.isActive === false ? "INACTIVE" : "ACTIVE"})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `toggle-cat-${cat.id}`,
                            () =>
                              updateAdminCategory(cat.id, {
                                isActive: cat.isActive === false,
                              }),
                            "Category status updated."
                          )
                        }
                        className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase text-white"
                      >
                        {cat.isActive === false ? "Activate" : "Deactivate"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `del-cat-${cat.id}`,
                            () => deleteAdminCategory(cat.id),
                            "Category removed/deactivated."
                          )
                        }
                        className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: CITIES CMS */}
          {tab === "cities" && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newCityName.trim()) return;
                  runAction(
                    "create-city",
                    async () => {
                      await createAdminCity({
                        name: newCityName.trim(),
                        state: newCityState.trim() || undefined,
                        isActive: true,
                      });
                      setNewCityName("");
                      setNewCityState("");
                    },
                    "City added."
                  );
                }}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 flex flex-wrap gap-3"
              >
                <input
                  type="text"
                  required
                  value={newCityName}
                  onChange={(e) => setNewCityName(e.target.value)}
                  placeholder="City name (e.g. Lagos)"
                  className="flex-1 min-w-[180px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={newCityState}
                  onChange={(e) => setNewCityState(e.target.value)}
                  placeholder="State / Region (optional)"
                  className="flex-1 min-w-[180px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busyKey === "create-city"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add City</span>
                </button>
              </form>

              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] divide-y divide-white/10">
                {cities.map((c) => (
                  <div
                    key={c.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <span className="font-bold text-white">{c.name}</span>
                      {c.state && <span className="text-white/55"> • {c.state}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          `toggle-city-${c.id}`,
                          () =>
                            updateAdminCity(c.id, {
                              isActive: c.isActive === false,
                            }),
                          "City updated."
                        )
                      }
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase text-white"
                    >
                      {c.isActive === false ? "Enable" : "Disable"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: HOMEPAGE BANNERS CMS */}
          {tab === "banners" && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBannerTitle.trim() || !newBannerImage.trim()) return;
                  runAction(
                    "create-banner",
                    async () => {
                      await createAdminBanner({
                        title: newBannerTitle.trim(),
                        subtitle: newBannerSubtitle.trim() || undefined,
                        imageUrl: newBannerImage.trim(),
                        ctaLabel: newBannerCtaLabel.trim() || undefined,
                        ctaUrl: newBannerCtaUrl.trim() || undefined,
                        isActive: true,
                      });
                      setNewBannerTitle("");
                      setNewBannerSubtitle("");
                      setNewBannerImage("");
                    },
                    "Homepage banner published."
                  );
                }}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold font-mono uppercase text-[#9ee04a]">
                  Create Homepage Hero Banner
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newBannerTitle}
                    onChange={(e) => setNewBannerTitle(e.target.value)}
                    placeholder="Banner Headline *"
                    className="rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                  />
                  <input
                    type="url"
                    required
                    value={newBannerImage}
                    onChange={(e) => setNewBannerImage(e.target.value)}
                    placeholder="Background Image URL *"
                    className="rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newBannerSubtitle}
                    onChange={(e) => setNewBannerSubtitle(e.target.value)}
                    placeholder="Subtitle (optional)"
                    className="rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newBannerCtaLabel}
                      onChange={(e) => setNewBannerCtaLabel(e.target.value)}
                      placeholder="CTA Label"
                      className="rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={newBannerCtaUrl}
                      onChange={(e) => setNewBannerCtaUrl(e.target.value)}
                      placeholder="CTA Path (/events)"
                      className="rounded-xl border border-white/15 bg-[#171717] p-2.5 text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "create-banner"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Publish Banner</span>
                </button>
              </form>

              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] divide-y divide-white/10">
                {banners.map((b) => (
                  <div
                    key={b.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <p className="font-bold text-white">{b.title}</p>
                      <p className="text-[11px] text-white/55">
                        {b.ctaUrl || "No link"} •{" "}
                        {b.isActive === false ? "HIDDEN" : "ACTIVE"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `toggle-banner-${b.id}`,
                            () =>
                              updateAdminBanner(b.id, {
                                isActive: b.isActive === false,
                              }),
                            "Banner visibility updated."
                          )
                        }
                        className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase text-white"
                      >
                        {b.isActive === false ? "Show" : "Hide"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `del-banner-${b.id}`,
                            () => deleteAdminBanner(b.id),
                            "Banner deleted."
                          )
                        }
                        className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
"use client";

import { useState, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sparkles,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Building2,
  Upload,
  Rocket,
  Phone,
  Mail,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { normalizeSocialPayload } from "@/lib/socials";
import {
  getDirectorCodeErrorMessage,
  isInvalidDirectorCodeError,
} from "@/lib/director-codes";
import { useAuth } from "@/components/shared/AuthProvider";
import { PhoneVerificationCard } from "@/components/auth/PhoneVerificationCard";
import { HostBankGuard } from "@/components/host/HostBankGuard";
import { DirectorCodeInput } from "@/components/shared/DirectorCodeInput";
import type { ValidatedDirectorCode } from "@/types/director-codes";
import {
  CategoryDto,
  CityDto,
  HostEventDto,
  HostProfileResponseDto,
} from "@/types/api";

interface TicketTierForm {
  name: string;
  description: string;
  priceNaira: string;
  capacity: string;
  minPerOrder: string;
  maxPerOrder: string;
}

export default function HostEventBuilderPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading, refreshUser } = useAuth();

  const [cities, setCities] = useState<CityDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);

  // Contact verification state (required before onboarding if phone/email unverified)
  const [contactKind, setContactKind] = useState<"PHONE" | "EMAIL">("PHONE");
  const [contactValue, setContactValue] = useState("");
  const [contactCode, setContactCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [verifyingContact, setVerifyingContact] = useState(false);

  // Host onboarding state
  const [displayName, setDisplayName] = useState("");
  const [organisationName, setOrganisationName] = useState("");
  const [bio, setBio] = useState("");
  const [instagram, setInstagram] = useState("");
  const [twitter, setTwitter] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [website, setWebsite] = useState("");
  const [directorCodeResult, setDirectorCodeResult] =
    useState<ValidatedDirectorCode | null>(null);
  const [directorCodeResetKey, setDirectorCodeResetKey] = useState(0);
  const [onboarding, setOnboarding] = useState(false);

  // Event builder state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [isVirtual, setIsVirtual] = useState(false);
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [city, setCity] = useState("Lagos");
  const [mapUrl, setMapUrl] = useState("");
  const [onlineUrl, setOnlineUrl] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [refundType, setRefundType] = useState<"NO_REFUNDS" | "UNTIL_DATE" | "FULL_REFUND">("NO_REFUNDS");
  const [refundDeadline, setRefundDeadline] = useState("");
  const [feeBearer, setFeeBearer] = useState<"BUYER" | "HOST">("BUYER");
  const [publishImmediately, setPublishImmediately] = useState(true);

  const [tiers, setTiers] = useState<TicketTierForm[]>([
    {
      name: "Regular Access",
      description: "Standard event admission",
      priceNaira: "5000",
      capacity: "100",
      minPerOrder: "1",
      maxPerOrder: "10",
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleDirectorCodeInvalid = useCallback((err: unknown) => {
    setDirectorCodeResult(null);
    setDirectorCodeResetKey((prev) => prev + 1);
    setErrorMsg(
      getDirectorCodeErrorMessage(
        err,
        "That director code is no longer valid. Try another code or continue without one."
      )
    );
  }, []);

  useEffect(() => {
    if (user) {
      if (!displayName && user.fullName) setDisplayName(user.fullName);
      if (!organisationName && user.companyName) setOrganisationName(user.companyName);
      const userSocials = (
        user as {
          socials?: {
            instagram?: string | null;
            twitter?: string | null;
            tiktok?: string | null;
            website?: string | null;
          } | null;
        }
      ).socials;
      if (userSocials) {
        if (!instagram && userSocials.instagram) setInstagram(userSocials.instagram);
        if (!twitter && userSocials.twitter) setTwitter(userSocials.twitter);
        if (!tiktok && userSocials.tiktok) setTiktok(userSocials.tiktok);
        if (!website && userSocials.website) setWebsite(userSocials.website);
      }
      if (!user.emailVerified) {
        setContactKind("EMAIL");
        setContactValue(user.email || "");
      } else if (!user.phoneVerified) {
        setContactKind("PHONE");
        setContactValue(user.phone || "");
      }
    }
  }, [user, displayName, organisationName, instagram, twitter, tiktok, website]);

  useEffect(() => {
    Promise.all([
      apiRequest<CityDto[]>("/api/v1/cities", { skipAuth: true }).catch(() => []),
      apiRequest<CategoryDto[]>("/api/v1/categories", { skipAuth: true }).catch(() => []),
    ]).then(([cityList, catList]) => {
      const safeCities = Array.isArray(cityList) ? cityList : [];
      const safeCats = Array.isArray(catList) ? catList : [];
      setCities(safeCities);
      setCategories(safeCats);
      if (safeCities.length > 0) setCity(safeCities[0].name);
      if (safeCats.length > 0) setCategory(safeCats[0].slug);
    });
  }, []);

  const isHost = Boolean(user?.roles?.includes("HOST") || user?.hostProfile);
  const needsVerification = Boolean(user && (!user.emailVerified || !user.phoneVerified));
  const verificationComplete = Boolean(user?.emailVerified && user?.phoneVerified);

  const selectContactKind = (kind: "PHONE" | "EMAIL") => {
    if (kind === "EMAIL" && user?.emailVerified) return;
    if (kind === "PHONE" && user?.phoneVerified) return;
    setContactKind(kind);
    setContactValue(kind === "EMAIL" ? user?.email || "" : user?.phone || "");
    setCodeSent(false);
    setContactCode("");
  };

  const handleRequestContactOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setVerifyingContact(true);
    try {
      await apiRequest<null>("/api/v1/auth/contact/request", {
        method: "POST",
        body: { kind: contactKind, value: contactValue.trim() },
      });
      setCodeSent(true);
      setSuccessMsg(`Verification code sent to ${contactValue.trim()}.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to send verification code.");
    } finally {
      setVerifyingContact(false);
    }
  };

  const handleConfirmContactOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setVerifyingContact(true);
    try {
      await apiRequest("/api/v1/auth/contact/confirm", {
        method: "POST",
        body: {
          kind: contactKind,
          value: contactValue.trim(),
          code: contactCode.trim(),
        },
      });
      setCodeSent(false);
      setContactCode("");
      await refreshUser();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth"] }),
        queryClient.invalidateQueries({ queryKey: ["hosts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      if (contactKind === "EMAIL" && user && !user.phoneVerified) {
        setContactKind("PHONE");
        setContactValue(user.phone || "");
      } else if (contactKind === "PHONE" && user && !user.emailVerified) {
        setContactKind("EMAIL");
        setContactValue(user.email || "");
      }
      setSuccessMsg(`${contactKind} verified on your account.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Invalid verification code.");
    } finally {
      setVerifyingContact(false);
    }
  };

  const handleOnboardHost = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!verificationComplete) {
      setErrorMsg("Verify both your email and Nigerian phone number before activating your host account.");
      return;
    }
    setOnboarding(true);
    try {
      const socialsPayload = normalizeSocialPayload({
        instagram,
        twitter,
        tiktok,
        website,
      });

      await apiRequest<HostProfileResponseDto>("/api/v1/hosts/onboard", {
        method: "POST",
        body: {
          displayName: displayName.trim(),
          ...(organisationName.trim() ? { organisationName: organisationName.trim() } : {}),
          ...(bio.trim() ? { bio: bio.trim() } : {}),
          ...(Object.keys(socialsPayload).length > 0 ? { socials: socialsPayload } : {}),
          ...(directorCodeResult ? { directorCode: directorCodeResult.code } : {}),
        },
      });
      await refreshUser();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth"] }),
        queryClient.invalidateQueries({ queryKey: ["hosts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["events"] }),
      ]);
      setSuccessMsg("Host profile activated! You can now create and publish events.");
    } catch (err) {
      if (isInvalidDirectorCodeError(err)) {
        handleDirectorCodeInvalid(err);
        return;
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Could not complete host onboarding. Ensure both email and phone are verified."
      );
    } finally {
      setOnboarding(false);
    }
  };

  const handleBannerUpload = async (file: File) => {
    setUploadingBanner(true);
    setErrorMsg(null);
    try {
      const sig = await apiRequest<{
        uploadUrl: string;
        apiKey: string;
        timestamp: number;
        signature: string;
        folder: string;
      }>("/api/v1/uploads/signature", {
        method: "POST",
        body: { folder: "events" },
      });

      const form = new FormData();
      form.append("file", file);
      form.append("api_key", sig.apiKey);
      form.append("timestamp", String(sig.timestamp));
      form.append("signature", sig.signature);
      form.append("folder", sig.folder);

      const uploadRes = await fetch(sig.uploadUrl, { method: "POST", body: form });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok || !uploadJson.secure_url) {
        throw new Error(uploadJson?.error?.message || "Cloudinary upload failed.");
      }
      setBannerUrl(uploadJson.secure_url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Banner upload failed.");
    } finally {
      setUploadingBanner(false);
    }
  };

  const addTier = () => {
    setTiers((prev) => [
      ...prev,
      {
        name: "VIP Access",
        description: "",
        priceNaira: "15000",
        capacity: "50",
        minPerOrder: "1",
        maxPerOrder: "5",
      },
    ]);
  };

  const updateTier = (index: number, field: keyof TicketTierForm, value: string) => {
    setTiers((prev) => prev.map((t, idx) => (idx === index ? { ...t, [field]: value } : t)));
  };

  const removeTier = (index: number) => {
    if (tiers.length <= 1) return;
    setTiers((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!startAt || !endAt) {
      setErrorMsg("Select both event start and end date/time.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest<HostEventDto>("/api/v1/host/events", {
        method: "POST",
        body: {
          title: title.trim(),
          description: description.trim(),
          category: category || "music",
          isVirtual,
          ...(isVirtual
            ? { onlineUrl: onlineUrl.trim() }
            : {
                venue: {
                  name: venueName.trim(),
                  address: venueAddress.trim(),
                  city,
                  ...(mapUrl.trim() ? { mapUrl: mapUrl.trim() } : {}),
                },
              }),
          startAt: new Date(startAt).toISOString(),
          endAt: new Date(endAt).toISOString(),
          timezone: "Africa/Lagos",
          ...(bannerUrl.trim() ? { bannerUrl: bannerUrl.trim() } : {}),
          refundPolicy: {
            type: refundType,
            ...(refundType === "UNTIL_DATE" && refundDeadline
              ? { refundDeadline: new Date(refundDeadline).toISOString() }
              : {}),
          },
          feeBearer,
          ticketTypes: tiers.map((t, idx) => ({
            name: t.name.trim(),
            ...(t.description.trim() ? { description: t.description.trim() } : {}),
            priceMinor: Math.round(Math.max(0, Number(t.priceNaira || 0)) * 100),
            capacity: Math.max(1, Number(t.capacity || 1)),
            minPerOrder: Math.max(1, Number(t.minPerOrder || 1)),
            maxPerOrder: Math.max(1, Number(t.maxPerOrder || 10)),
            sortOrder: idx,
          })),
        },
      });

      if (publishImmediately) {
        await apiRequest<HostEventDto>(
          `/api/v1/host/events/${encodeURIComponent(created.id)}/publish`,
          { method: "POST" }
        );
      }

      router.push(`/host/events/${created.id}`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to create event.");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center gap-2 font-mono text-xs">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Loading Host Studio...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="border-b border-white/10 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-[#9ee04a]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Self-Service Organizer Studio</span>
            </p>
            <h1 className="text-3xl font-black tracking-tight mt-1">Host an Event</h1>
          </div>

          {isHost && (
            <Link
              href="/dashboard"
              className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] text-xs font-mono font-bold uppercase"
            >
              Open Host Dashboard →
            </Link>
          )}
        </div>

        {user && <PhoneVerificationCard />}
        {user && isHost && <HostBankGuard />}

        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl border border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a] text-xs font-mono font-bold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {!user ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-10 text-center space-y-4">
            <h2 className="text-xl font-extrabold">Sign in to Launch Your Event</h2>
            <p className="text-xs text-white/60 max-w-md mx-auto">
              Create an account or sign in to set up your organizer profile, ticket tiers, and NIBSS payout bank details.
            </p>
            <Link
              href="/login"
              className="inline-flex px-6 py-3 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
            >
              Sign Up / Sign In
            </Link>
          </div>
        ) : !isHost ? (
          <div className="space-y-6">
            {/* Contact Verification Step if email or phone is unverified */}
            {needsVerification && (
              <div className="rounded-2xl border border-amber-500/40 bg-[#0f0f0f] p-6 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-mono uppercase text-amber-300 font-bold">
                    Step 1 of 2 • Verify Contact Channels
                  </p>
                  <h2 className="text-lg font-extrabold">
                    Verify Your Email &amp; Nigerian Phone Number
                  </h2>
                  <p className="text-xs text-white/60">
                    Email Verified:{" "}
                    <strong className={user.emailVerified ? "text-[#9ee04a]" : "text-rose-400"}>
                      {user.emailVerified ? "Yes" : "No"}
                    </strong>{" "}
                    • Phone Verified:{" "}
                    <strong className={user.phoneVerified ? "text-[#9ee04a]" : "text-rose-400"}>
                      {user.phoneVerified ? "Yes" : "No"}
                    </strong>
                  </p>
                </div>

                <div className="flex gap-2 text-xs font-mono">
                  <button
                    type="button"
                    disabled={Boolean(user.phoneVerified)}
                    onClick={() => selectContactKind("PHONE")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                      contactKind === "PHONE"
                        ? "border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a] font-bold"
                        : "border-white/15 text-white/60"
                    } disabled:cursor-not-allowed disabled:opacity-40`}
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>Verify Phone</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(user.emailVerified)}
                    onClick={() => selectContactKind("EMAIL")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                      contactKind === "EMAIL"
                        ? "border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a] font-bold"
                        : "border-white/15 text-white/60"
                    } disabled:cursor-not-allowed disabled:opacity-40`}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Verify Email</span>
                  </button>
                </div>

                {!codeSent ? (
                  <form onSubmit={handleRequestContactOtp} className="flex flex-col sm:flex-row gap-3">
                    <input
                      type={contactKind === "EMAIL" ? "email" : "tel"}
                      required
                      value={contactValue}
                      onChange={(e) => setContactValue(e.target.value)}
                      placeholder={
                        contactKind === "EMAIL" ? "you@example.com" : "+2348031234567"
                      }
                      className="flex-1 px-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                    />
                    <button
                      type="submit"
                      disabled={verifyingContact}
                      className="px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
                    >
                      {verifyingContact ? "Sending..." : "Send Code"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmContactOtp} className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={contactCode}
                      onChange={(e) => setContactCode(e.target.value)}
                      placeholder="Enter 6-digit verification code"
                      className="flex-1 px-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm font-mono text-white focus:outline-none focus:border-[#9ee04a]"
                    />
                    <button
                      type="submit"
                      disabled={verifyingContact}
                      className="px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
                    >
                      {verifyingContact ? "Confirming..." : "Confirm Code"}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Host Onboarding Form */}
            <form
              onSubmit={handleOnboardHost}
              className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#9ee04a]">
                <Building2 className="h-4 w-4" />
                <span>Activate Organizer Profile</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Public Host Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Lagos Jazz Collective"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Registered Company / Brand (Optional)
                  </label>
                  <input
                    type="text"
                    value={organisationName}
                    onChange={(e) => setOrganisationName(e.target.value)}
                    placeholder="e.g. LJC Events Ltd"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono font-bold mb-1.5">Host Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell attendees about your events and experiences..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-mono font-bold text-white/80">
                  Public Social Handles (Helps attendees verify your brand)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="Instagram (@handle)"
                    className="w-full px-3.5 py-2 rounded-xl border border-white/15 bg-[#161616] text-xs font-mono text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                  <input
                    type="text"
                    value={twitter}
                    onChange={(e) => setTwitter(e.target.value)}
                    placeholder="X / Twitter (@handle)"
                    className="w-full px-3.5 py-2 rounded-xl border border-white/15 bg-[#161616] text-xs font-mono text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                  <input
                    type="text"
                    value={tiktok}
                    onChange={(e) => setTiktok(e.target.value)}
                    placeholder="TikTok (@handle)"
                    className="w-full px-3.5 py-2 rounded-xl border border-white/15 bg-[#161616] text-xs font-mono text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="Website (https://...)"
                    className="w-full px-3.5 py-2 rounded-xl border border-white/15 bg-[#161616] text-xs font-mono text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>
              </div>

              <DirectorCodeInput
                key={`host-onboard-director-code-${directorCodeResetKey}`}
                context="signup"
                onValidated={setDirectorCodeResult}
                disabled={onboarding}
              />

              <button
                type="submit"
                disabled={onboarding || !verificationComplete}
                className="px-6 py-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center gap-2"
              >
                {onboarding ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                <span>Activate Host Account</span>
              </button>
            </form>
          </div>
        ) : (
          /* LIVE EVENT CREATION FORM */
          <form onSubmit={handleCreateEvent} className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4">
              <h2 className="text-lg font-extrabold">1. Event Details &amp; Schedule</h2>

              <div>
                <label className="block text-xs font-mono font-bold mb-1.5">Event Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Detty December Rave: Victoria Island"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-bold mb-1.5">Description *</label>
                <textarea
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Lineup, dress code, gate rules, and experience highlights..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  >
                    {categories.length === 0 && <option value="music">Music &amp; Nightlife</option>}
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">Event Format *</label>
                  <select
                    value={isVirtual ? "VIRTUAL" : "IN_PERSON"}
                    onChange={(e) => setIsVirtual(e.target.value === "VIRTUAL")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  >
                    <option value="IN_PERSON">In-Person Venue</option>
                    <option value="VIRTUAL">Virtual / Online Stream</option>
                  </select>
                </div>
              </div>

              {isVirtual ? (
                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Private Joining Link (Revealed Only to Ticket Holders) *
                  </label>
                  <input
                    type="url"
                    required
                    value={onlineUrl}
                    onChange={(e) => setOnlineUrl(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono font-bold mb-1.5">Venue Name *</label>
                    <input
                      type="text"
                      required
                      value={venueName}
                      onChange={(e) => setVenueName(e.target.value)}
                      placeholder="e.g. Landmark Centre"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-bold mb-1.5">City *</label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                    >
                      {cities.length === 0 && <option value="Lagos">Lagos</option>}
                      {cities.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-mono font-bold mb-1.5">
                      Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={venueAddress}
                      onChange={(e) => setVenueAddress(e.target.value)}
                      placeholder="Plot 2 & 3 Water Corporation Drive, Victoria Island"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-mono font-bold mb-1.5">
                      Google Maps URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={mapUrl}
                      onChange={(e) => setMapUrl(e.target.value)}
                      placeholder="https://maps.google.com/?q=..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Starts At (Africa/Lagos) *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Ends At (Africa/Lagos) *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>
              </div>

              {/* Banner Upload */}
              <div className="space-y-2">
                <label className="block text-xs font-mono font-bold">
                  Event Cover Banner (Direct Upload or HTTPS URL)
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="url"
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    placeholder="https://res.cloudinary.com/..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-white/20 bg-white/5 hover:border-[#9ee04a] text-xs font-mono font-bold cursor-pointer">
                    <Upload className="h-4 w-4 text-[#9ee04a]" />
                    <span>{uploadingBanner ? "Uploading..." : "Upload Image"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={uploadingBanner}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleBannerUpload(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Policy & Fee Bearer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">Refund Policy</label>
                  <select
                    value={refundType}
                    onChange={(e) =>
                      setRefundType(e.target.value as "NO_REFUNDS" | "UNTIL_DATE" | "FULL_REFUND")
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                  >
                    <option value="NO_REFUNDS">No Refunds</option>
                    <option value="UNTIL_DATE">Refundable Until Date</option>
                    <option value="FULL_REFUND">Full Refund Anytime</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Slotty Service Fee Bearer
                  </label>
                  <select
                    value={feeBearer}
                    onChange={(e) => setFeeBearer(e.target.value as "BUYER" | "HOST")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                  >
                    <option value="BUYER">Buyer Pays Fee at Checkout</option>
                    <option value="HOST">Host Absorbs Fee</option>
                  </select>
                </div>
              </div>

              {refundType === "UNTIL_DATE" && (
                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Refund Cutoff Date &amp; Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={refundDeadline}
                    onChange={(e) => setRefundDeadline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                  />
                </div>
              )}
            </div>

            {/* Ticket Tiers */}
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold">2. Ticket Tiers &amp; Hard Capacity</h2>
                  <p className="text-xs text-white/60">
                    Set price to 0 for free RSVP passes. Inventory is enforced atomically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addTier}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-[#9ee04a] hover:text-black text-xs font-mono font-bold uppercase transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Tier</span>
                </button>
              </div>

              <div className="space-y-4">
                {tiers.map((tier, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-[#151515] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-[#9ee04a]">
                        Tier #{idx + 1}
                      </span>
                      {tiers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeTier(idx)}
                          className="text-rose-400 hover:text-rose-300 p-1"
                          aria-label="Remove ticket tier"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-mono text-white/70 mb-1">
                          Pass Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.name}
                          onChange={(e) => updateTier(idx, "name", e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f0f0f] text-sm text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-mono text-white/70 mb-1">
                          Price (NGN) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="100"
                          required
                          value={tier.priceNaira}
                          onChange={(e) => updateTier(idx, "priceNaira", e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f0f0f] text-sm text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-mono text-white/70 mb-1">
                          Hard Capacity *
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={tier.capacity}
                          onChange={(e) => updateTier(idx, "capacity", e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-white/15 bg-[#0f0f0f] text-sm text-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0f0f0f] p-5">
              <label className="inline-flex items-center gap-2.5 text-xs font-mono cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishImmediately}
                  onChange={(e) => setPublishImmediately(e.target.checked)}
                  className="h-4 w-4 accent-[#9ee04a]"
                />
                <span>Publish immediately after creation</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving Event...</span>
                  </>
                ) : (
                  <>
                    <Rocket className="h-4 w-4" />
                    <span>{publishImmediately ? "Create & Publish Event" : "Save as Draft"}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  User,
  ShieldCheck,
  Download,
  FileText,
  Loader2,
  CheckCircle2,
  Building2,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { downloadProtectedFile } from "@/lib/download-file";
import { PhoneVerificationCard } from "@/components/auth/PhoneVerificationCard";
import { HostBankGuard } from "@/components/host/HostBankGuard";
import { ActiveSessionsPanel } from "@/components/ActiveSessionsPanel";
import { useAuth } from "@/components/shared/AuthProvider";
import { useQueryClient } from "@tanstack/react-query";
import {
  normalizeSocialPayload,
  normalizeSocialUrl,
  normalizeWebsiteUrl,
} from "@/lib/socials";

interface SocialsPayload {
  instagram?: string | null;
  twitter?: string | null;
  tiktok?: string | null;
  website?: string | null;
}

interface UserMeDto {
  id?: string;
  email?: string;
  fullName?: string;
  phone?: string;
  socials?: SocialsPayload | null;
}

interface HostMeDto {
  id?: string;
  displayName?: string;
  organisationName?: string;
  bio?: string;
  avatarUrl?: string;
  socials?: SocialsPayload | null;
}

interface DataRequestDto {
  id: string;
  type: "ACCESS" | "CORRECTION" | "DELETION";
  status: string;
  details?: string;
  createdAt?: string;
}

function validateSocialInputs(socials: {
  instagram: string;
  twitter: string;
  tiktok: string;
  website: string;
}): string | null {
  if (socials.instagram.trim() && !normalizeSocialUrl("instagram", socials.instagram)) {
    return "Enter a valid Instagram handle or http(s) profile URL.";
  }
  if (socials.twitter.trim() && !normalizeSocialUrl("twitter", socials.twitter)) {
    return "Enter a valid X/Twitter handle or http(s) profile URL.";
  }
  if (socials.tiktok.trim() && !normalizeSocialUrl("tiktok", socials.tiktok)) {
    return "Enter a valid TikTok handle or http(s) profile URL.";
  }
  if (socials.website.trim() && !normalizeWebsiteUrl(socials.website)) {
    return "Enter a valid Website URL using http:// or https://.";
  }
  return null;
}

export default function SettingsPage() {
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);

  // User Profile State
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [userInstagram, setUserInstagram] = useState("");
  const [userTwitter, setUserTwitter] = useState("");
  const [userTiktok, setUserTiktok] = useState("");
  const [userWebsite, setUserWebsite] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  const [userMsg, setUserMsg] = useState<string | null>(null);
  const [userErr, setUserErr] = useState<string | null>(null);

  // Host Profile State (if onboarded as a host)
  const [hasHostProfile, setHasHostProfile] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [organisationName, setOrganisationName] = useState("");
  const [bio, setBio] = useState("");
  const [hostInstagram, setHostInstagram] = useState("");
  const [hostTwitter, setHostTwitter] = useState("");
  const [hostTiktok, setHostTiktok] = useState("");
  const [hostWebsite, setHostWebsite] = useState("");
  const [savingHost, setSavingHost] = useState(false);
  const [hostMsg, setHostMsg] = useState<string | null>(null);
  const [hostErr, setHostErr] = useState<string | null>(null);

  // NDPA 2023 Privacy Requests
  const [privacyRequests, setPrivacyRequests] = useState<DataRequestDto[]>([]);
  const [requestType, setRequestType] = useState<"ACCESS" | "CORRECTION" | "DELETION">("ACCESS");
  const [requestDetails, setRequestDetails] = useState("");
  const [submittingPrivacy, setSubmittingPrivacy] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [privacyMsg, setPrivacyMsg] = useState<string | null>(null);
  const [privacyErr, setPrivacyErr] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [userRes, hostRes, reqsRes] = await Promise.all([
        apiRequest<UserMeDto>("/api/v1/users/me").catch(() => null),
        apiRequest<HostMeDto>("/api/v1/hosts/me").catch(() => null),
        apiRequest<DataRequestDto[] | { items?: DataRequestDto[] }>(
          "/api/v1/privacy/requests"
        ).catch(() => []),
      ]);

      if (userRes) {
        setFullName(userRes.fullName || "");
        setEmail(userRes.email || "");
        setUserInstagram(userRes.socials?.instagram || "");
        setUserTwitter(userRes.socials?.twitter || "");
        setUserTiktok(userRes.socials?.tiktok || "");
        setUserWebsite(userRes.socials?.website || "");
      }

      if (hostRes && (hostRes.id || hostRes.displayName)) {
        setHasHostProfile(true);
        setDisplayName(hostRes.displayName || "");
        setOrganisationName(hostRes.organisationName || "");
        setBio(hostRes.bio || "");
        setHostInstagram(hostRes.socials?.instagram || "");
        setHostTwitter(hostRes.socials?.twitter || "");
        setHostTiktok(hostRes.socials?.tiktok || "");
        setHostWebsite(hostRes.socials?.website || "");
      }

      const list = Array.isArray(reqsRes) ? reqsRes : reqsRes?.items || [];
      setPrivacyRequests(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserErr(null);
    setUserMsg(null);
    const validationError = validateSocialInputs({
      instagram: userInstagram,
      twitter: userTwitter,
      tiktok: userTiktok,
      website: userWebsite,
    });
    if (validationError) {
      setUserErr(validationError);
      return;
    }
    setSavingUser(true);
    try {
      await apiRequest("/api/v1/users/me", {
        method: "PATCH",
        body: {
          fullName: fullName.trim(),
          socials: normalizeSocialPayload({
            instagram: userInstagram,
            twitter: userTwitter,
            tiktok: userTiktok,
            website: userWebsite,
          }),
        },
      });
      await refreshUser();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth"] }),
        queryClient.invalidateQueries({ queryKey: ["hosts"] }),
        queryClient.invalidateQueries({ queryKey: ["hosts", "public"] }),
        queryClient.invalidateQueries({ queryKey: ["events"] }),
      ]);
      setUserMsg("Profile details and social handles updated.");
    } catch (err) {
      setUserErr(err instanceof ApiError ? err.message : "Could not update profile.");
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveHost = async (e: React.FormEvent) => {
    e.preventDefault();
    setHostErr(null);
    setHostMsg(null);
    const validationError = validateSocialInputs({
      instagram: hostInstagram,
      twitter: hostTwitter,
      tiktok: hostTiktok,
      website: hostWebsite,
    });
    if (validationError) {
      setHostErr(validationError);
      return;
    }
    setSavingHost(true);
    try {
      await apiRequest("/api/v1/hosts/me", {
        method: "PATCH",
        body: {
          displayName: displayName.trim(),
          organisationName: organisationName.trim() || undefined,
          bio: bio.trim() || undefined,
          socials: normalizeSocialPayload({
            instagram: hostInstagram,
            twitter: hostTwitter,
            tiktok: hostTiktok,
            website: hostWebsite,
          }),
        },
      });
      await refreshUser();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth"] }),
        queryClient.invalidateQueries({ queryKey: ["hosts"] }),
        queryClient.invalidateQueries({ queryKey: ["hosts", "public"] }),
        queryClient.invalidateQueries({ queryKey: ["events"] }),
      ]);
      setHostMsg("Public organizer profile and verification socials updated.");
    } catch (err) {
      setHostErr(err instanceof ApiError ? err.message : "Could not update host profile.");
    } finally {
      setSavingHost(false);
    }
  };

  const handleExportData = async () => {
    setPrivacyErr(null);
    setPrivacyMsg(null);
    setExportingData(true);
    try {
      await downloadProtectedFile("/api/v1/privacy/export", "slotty-ndpa-data-export.json");
      setPrivacyMsg("NDPA 2023 personal data export downloaded.");
    } catch {
      try {
        const data = await apiRequest<unknown>("/api/v1/privacy/export");
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "slotty-ndpa-data-export.json";
        a.click();
        URL.revokeObjectURL(url);
        setPrivacyMsg("NDPA 2023 personal data export downloaded.");
      } catch (err) {
        setPrivacyErr(err instanceof ApiError ? err.message : "Could not export user data.");
      }
    } finally {
      setExportingData(false);
    }
  };

  const handleCreatePrivacyRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrivacyErr(null);
    setPrivacyMsg(null);
    setSubmittingPrivacy(true);
    try {
      await apiRequest("/api/v1/privacy/requests", {
        method: "POST",
        body: {
          type: requestType,
          details: requestDetails.trim() || undefined,
        },
      });
      setRequestDetails("");
      setPrivacyMsg(`NDPA ${requestType} request logged with our Data Protection Officer.`);
      await loadAll();
    } catch (err) {
      setPrivacyErr(err instanceof ApiError ? err.message : "Failed to submit privacy request.");
    } finally {
      setSubmittingPrivacy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[75vh] bg-[#070707] text-white flex items-center justify-center gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span className="text-xs font-mono text-white/60">Loading workspace settings...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Account &amp; NDPA 2023 Governance
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
            Settings &amp; Workspace Tools
          </h1>
        </div>

        {/* 1. User Profile */}
        <form
          onSubmit={handleSaveUser}
          className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
            <User className="h-4 w-4" />
            <span>Attendee Identity &amp; Socials</span>
          </div>

          {userErr && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
              {userErr}
            </div>
          )}
          {userMsg && (
            <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{userMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono text-white/70 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ada Obi"
                className="w-full rounded-xl border border-white/15 bg-[#161616] px-4 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-white/70 mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={email}
                className="w-full rounded-xl border border-white/10 bg-[#121212] px-4 py-2.5 text-sm font-mono text-white/50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-mono text-white/60 mb-1">Instagram</label>
              <input
                type="text"
                value={userInstagram}
                onChange={(e) => setUserInstagram(e.target.value)}
                placeholder="@username"
                className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-white/60 mb-1">X (Twitter)</label>
              <input
                type="text"
                value={userTwitter}
                onChange={(e) => setUserTwitter(e.target.value)}
                placeholder="@username"
                className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-white/60 mb-1">TikTok</label>
              <input
                type="text"
                value={userTiktok}
                onChange={(e) => setUserTiktok(e.target.value)}
                placeholder="@username"
                className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-white/60 mb-1">Website</label>
              <input
                type="text"
                value={userWebsite}
                onChange={(e) => setUserWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingUser}
            className="inline-flex items-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
          >
            {savingUser && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{savingUser ? "Saving..." : "Save Profile"}</span>
          </button>
        </form>

        {/* 2. Phone Verification */}
        <PhoneVerificationCard />

        {/* 2a. Active Logged-In Devices */}
        <ActiveSessionsPanel />

        {/* 3. Host Profile & Direct Settlement Bank (if onboarded) */}
        {hasHostProfile && (
          <>
            <form
              onSubmit={handleSaveHost}
              className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
                <Building2 className="h-4 w-4" />
                <span>Public Organizer Profile &amp; Verification Socials</span>
              </div>

              {hostErr && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
                  {hostErr}
                </div>
              )}
              {hostMsg && (
                <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a]">
                  {hostMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono text-white/70 mb-1">
                    Organizer Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-4 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-white/70 mb-1">
                    Registered Organisation (Optional)
                  </label>
                  <input
                    type="text"
                    value={organisationName}
                    onChange={(e) => setOrganisationName(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-4 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono text-white/70 mb-1">Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell attendees about the live experiences you host..."
                  className="w-full rounded-xl border border-white/15 bg-[#161616] px-4 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-mono text-white/60">
                  Public Social Handles (Shown on your event pages &amp; organizer profile)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-white/60 mb-1">Instagram</label>
                    <input
                      type="text"
                      value={hostInstagram}
                      onChange={(e) => setHostInstagram(e.target.value)}
                      placeholder="@lagosjazz"
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-white/60 mb-1">X (Twitter)</label>
                    <input
                      type="text"
                      value={hostTwitter}
                      onChange={(e) => setHostTwitter(e.target.value)}
                      placeholder="@lagosjazz"
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-white/60 mb-1">TikTok</label>
                    <input
                      type="text"
                      value={hostTiktok}
                      onChange={(e) => setHostTiktok(e.target.value)}
                      placeholder="@lagosjazz"
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-white/60 mb-1">Website</label>
                    <input
                      type="text"
                      value={hostWebsite}
                      onChange={(e) => setHostWebsite(e.target.value)}
                      placeholder="https://lagosjazz.ng"
                      className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingHost}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-[#9ee04a] hover:text-black disabled:opacity-50 px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-white transition-colors"
              >
                {savingHost && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{savingHost ? "Saving..." : "Update Organizer Profile"}</span>
              </button>
            </form>

            <HostBankGuard />
          </>
        )}

        {/* 4. NDPA 2023 Data Privacy Portal */}
        <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
                <ShieldCheck className="h-4 w-4" />
                <span>NDPA 2023 Data Subject Rights</span>
              </div>
              <p className="text-xs text-white/65">
                Download a portable copy of your personal records or file an official Access,
                Correction, or Erasure request.
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportData}
              disabled={exportingData}
              className="inline-flex items-center gap-2 rounded-xl border border-[#9ee04a]/60 bg-[#9ee04a]/15 hover:bg-[#9ee04a] hover:text-black px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-[#9ee04a] transition-colors"
            >
              {exportingData ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Export My Data (JSON)</span>
            </button>
          </div>

          {privacyErr && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
              {privacyErr}
            </div>
          )}
          {privacyMsg && (
            <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a]">
              {privacyMsg}
            </div>
          )}

          <form onSubmit={handleCreatePrivacyRequest} className="space-y-3 border-t border-white/10 pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={requestType}
                onChange={(e) =>
                  setRequestType(e.target.value as "ACCESS" | "CORRECTION" | "DELETION")
                }
                className="rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
              >
                <option value="ACCESS">ACCESS (Data Audit)</option>
                <option value="CORRECTION">CORRECTION (Rectify Info)</option>
                <option value="DELETION">DELETION (Right to Erasure)</option>
              </select>

              <input
                type="text"
                value={requestDetails}
                onChange={(e) => setRequestDetails(e.target.value)}
                placeholder="Optional details (e.g. what record to correct)"
                className="sm:col-span-2 rounded-xl border border-white/15 bg-[#161616] px-4 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#9ee04a] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submittingPrivacy}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-[#9ee04a] hover:text-black disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-white transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{submittingPrivacy ? "Submitting..." : "Submit NDPA Request"}</span>
            </button>
          </form>

          {privacyRequests.length > 0 && (
            <div className="space-y-2 border-t border-white/10 pt-4">
              <p className="text-[11px] font-mono uppercase text-white/50">Submitted Requests</p>
              {privacyRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#151515] px-4 py-2.5 text-xs font-mono"
                >
                  <span>
                    <strong className="text-white">{req.type}</strong>
                    {req.details ? ` — ${req.details}` : ""}
                  </span>
                  <span className="rounded-md bg-[#9ee04a]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#9ee04a]">
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Shield,
  KeyRound,
  UserPlus,
  Check,
  X,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { formatApiError } from "@/lib/api-client";
import {
  getAdminRoles,
  createAdminRole,
  updateAdminRole,
  deleteAdminRole,
  getAdminAccounts,
  grantAdminAccess,
  updateAdminAccount,
  resetAdminAccount2FA,
  getAdminApprovals,
  decideAdminApproval,
} from "@/lib/slotty-admin-api";

interface AdminRoleItem {
  key: string;
  name: string;
  permissions?: unknown[];
  isSystem?: boolean;
}

interface AdminAccountItem {
  id: string;
  email?: string;
  fullName?: string;
  roleKeys?: unknown[];
  roles?: unknown[];
  isActive?: boolean;
  mfaEnabled?: boolean;
}

interface SecondApprovalItem {
  id: string;
  type?: string;
  summary?: unknown;
  requestedBy?: unknown;
  status?: string;
  createdAt?: string;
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

function safeText(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value.trim() || fallback;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["fullName", "name", "label", "title", "email", "key", "id", "_id"]) {
      const candidate = obj[key];
      if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function toStringList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        return safeText(obj.key ?? obj.name ?? obj.permission ?? "");
      }
      return "";
    })
    .filter(Boolean);
}

function formatActor(actor: unknown): string {
  if (!actor) return "";
  if (typeof actor === "string") return actor.trim();
  if (typeof actor === "object") {
    const obj = actor as Record<string, unknown>;
    const name = safeText(obj.fullName ?? obj.name);
    const email = safeText(obj.email);
    if (name && email && name !== email) return `${name} (${email})`;
    return name || email || safeText(obj.id ?? obj._id);
  }
  return safeText(actor);
}

function humanizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function formatEntryValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    const items = value.map((v) => formatEntryValue(v)).filter((v) => v !== "—");
    return items.length > 0 ? items.join(", ") : "—";
  }
  return safeText(value, "—");
}

function ApprovalSummaryDetails({
  summary,
  fallbackId,
}: {
  summary: unknown;
  fallbackId: string;
}) {
  if (summary === null || summary === undefined || summary === "") {
    return <p className="text-[11px] text-white/55">{fallbackId}</p>;
  }

  if (typeof summary === "string" || typeof summary === "number" || typeof summary === "boolean") {
    return <p className="text-[11px] text-white/75">{String(summary)}</p>;
  }

  if (typeof summary !== "object" || Array.isArray(summary)) {
    return <p className="text-[11px] text-white/75">{formatEntryValue(summary)}</p>;
  }

  const obj = summary as Record<string, unknown>;
  const isBankChange =
    "bankName" in obj || "accountNumberLast4" in obj || "accountName" in obj;

  if (isBankChange) {
    const hostDisplayName = safeText(obj.hostDisplayName);
    const legalName = safeText(obj.legalName);
    const bankName = safeText(obj.bankName, "Unknown bank");
    const accountName = safeText(obj.accountName);
    const last4 = safeText(obj.accountNumberLast4);
    const nameMatches = typeof obj.nameMatches === "boolean" ? obj.nameMatches : null;
    const replacesExisting = obj.replacesExisting === true;

    return (
      <div className="mt-1.5 space-y-1.5 text-[11px] text-white/75">
        {(hostDisplayName || legalName) && (
          <p>
            Host: <span className="text-white font-semibold">{hostDisplayName || legalName}</span>
            {hostDisplayName && legalName && legalName !== hostDisplayName && (
              <span className="text-white/55"> (Legal: {legalName})</span>
            )}
          </p>
        )}
        <p>
          Bank: <span className="text-white">{bankName}</span>
          {last4 && <span className="text-white/80"> • •••• {last4}</span>}
          {accountName && <span className="text-white/70"> • {accountName}</span>}
        </p>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {nameMatches !== null && (
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                nameMatches
                  ? "border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]"
                  : "border-rose-500/40 bg-rose-500/15 text-rose-300"
              }`}
            >
              {nameMatches ? "Name Matches" : "Name Mismatch"}
            </span>
          )}
          {replacesExisting && (
            <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
              Replaces Existing Account
            </span>
          )}
        </div>
      </div>
    );
  }

  const entries = Object.entries(obj).filter(
    ([, val]) => val !== null && val !== undefined && val !== ""
  );
  if (entries.length === 0) {
    return <p className="text-[11px] text-white/55">{fallbackId}</p>;
  }

  return (
    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/70">
      {entries.map(([key, val]) => (
        <span key={key}>
          <span className="text-white/45">{humanizeKey(key)}:</span>{" "}
          <span className="text-white/90">{formatEntryValue(val)}</span>
        </span>
      ))}
    </div>
  );
}

export default function AdminSecurityAndRbacPage() {
  const [roles, setRoles] = useState<AdminRoleItem[]>([]);
  const [admins, setAdmins] = useState<AdminAccountItem[]>([]);
  const [approvals, setApprovals] = useState<SecondApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // New Role form
  const [roleKey, setRoleKey] = useState("");
  const [roleName, setRoleName] = useState("");
  const [rolePerms, setRolePerms] = useState("events:read, refunds:approve");

  // Grant Admin form
  const [adminEmail, setAdminEmail] = useState("");
  const [adminRoleInput, setAdminRoleInput] = useState("OPS_ADMIN");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, adminsRes, approvalsRes] = await Promise.all([
        getAdminRoles().catch(() => []),
        getAdminAccounts().catch(() => []),
        getAdminApprovals().catch(() => []),
      ]);
      setRoles(toList<AdminRoleItem>(rolesRes, "roles"));
      setAdmins(toList<AdminAccountItem>(adminsRes, "admins"));
      setApprovals(toList<SecondApprovalItem>(approvalsRes, "approvals"));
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
      setBannerErr(formatApiError(err, "Action failed."));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          Dual-Control Governance &amp; RBAC
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">
          Security, Roles &amp; Second-Approvals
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

      {loading ? (
        <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
          <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
          <span>Loading RBAC &amp; dual-control queues...</span>
        </div>
      ) : (
        <>
          {/* 1. SECOND-APPROVAL QUEUE */}
          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#9ee04a]" />
              <h2 className="text-base font-extrabold">
                Second-Approval Queue ({approvals.length})
              </h2>
            </div>
            {approvals.length === 0 ? (
              <p className="text-xs font-mono text-white/50">
                No high-risk actions awaiting secondary sign-off.
              </p>
            ) : (
              <div className="space-y-2.5">
                {approvals.map((ap) => {
                  const st = safeText(ap.status, "PENDING").toUpperCase();
                  const typeLabel = safeText(ap.type, "SENSITIVE_ACTION");
                  const requester = formatActor(ap.requestedBy);
                  return (
                    <div
                      key={ap.id}
                      className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-start justify-between gap-3 text-xs font-mono"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-white">
                          {typeLabel} <span className="text-white/40">• {ap.id}</span>
                        </p>
                        <ApprovalSummaryDetails summary={ap.summary} fallbackId={ap.id} />
                        {requester && (
                          <p className="mt-1.5 text-[11px] text-white/50">
                            Requested by: {requester}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded bg-white/5 px-2 py-1 text-[10px] font-bold uppercase text-[#9ee04a]">
                          {st}
                        </span>
                        {st === "PENDING" && (
                          <>
                            <button
                              type="button"
                              disabled={busyKey === `ap-${ap.id}`}
                              onClick={() =>
                                void runAction(
                                  `ap-${ap.id}`,
                                  () =>
                                    decideAdminApproval(ap.id, {
                                      decision: "APPROVE",
                                    }),
                                  "Second approval granted."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `ap-${ap.id}`}
                              onClick={() =>
                                void runAction(
                                  `ap-${ap.id}`,
                                  () =>
                                    decideAdminApproval(ap.id, {
                                      decision: "REJECT",
                                    }),
                                  "Second approval rejected."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300 disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. ADMIN ACCOUNTS & 2FA RESET */}
          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
            <h2 className="text-base font-extrabold">
              Admin Accounts ({admins.length})
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!adminEmail.trim()) return;
                void runAction(
                  "grant-admin",
                  async () => {
                    await grantAdminAccess({
                      email: adminEmail.trim(),
                      roleKeys: adminRoleInput
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    });
                    setAdminEmail("");
                  },
                  "Admin access granted."
                );
              }}
              className="flex flex-wrap gap-2.5"
            >
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="Existing user email..."
                className="flex-1 min-w-[200px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2 text-xs text-white"
              />
              <input
                type="text"
                required
                value={adminRoleInput}
                onChange={(e) => setAdminRoleInput(e.target.value)}
                placeholder="Role keys (comma-separated)"
                className="flex-1 min-w-[180px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2 text-xs font-mono text-white"
              />
              <button
                type="submit"
                disabled={busyKey === "grant-admin"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Grant Admin</span>
              </button>
            </form>

            <div className="space-y-2">
              {admins.map((adm) => {
                const active = adm.isActive !== false;
                const assignedRoles = toStringList(adm.roleKeys ?? adm.roles);
                const displayName =
                  safeText(adm.fullName) || safeText(adm.email) || adm.id;
                return (
                  <div
                    key={adm.id}
                    className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
                  >
                    <div>
                      <p className="font-bold text-white">{displayName}</p>
                      <p className="text-[11px] text-white/55">
                        Roles: {assignedRoles.join(", ") || "ADMIN"} •{" "}
                        {active ? "ACTIVE" : "DEACTIVATED"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyKey === `2fa-${adm.id}`}
                        onClick={() =>
                          void runAction(
                            `2fa-${adm.id}`,
                            () => resetAdminAccount2FA(adm.id),
                            "Admin 2FA reset; they must re-enrol on next login."
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold uppercase text-amber-300 disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Reset 2FA</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `toggle-adm-${adm.id}`}
                        onClick={() =>
                          void runAction(
                            `toggle-adm-${adm.id}`,
                            () =>
                              updateAdminAccount(adm.id, {
                                isActive: !active,
                              }),
                            active ? "Admin deactivated." : "Admin reactivated."
                          )
                        }
                        className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white disabled:opacity-50"
                      >
                        {active ? "Deactivate" : "Reactivate"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. CUSTOM ROLES & PERMISSIONS */}
          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
            <h2 className="text-base font-extrabold">
              Admin Roles &amp; Permissions ({roles.length})
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!roleKey.trim() || !roleName.trim()) return;
                void runAction(
                  "create-role",
                  async () => {
                    await createAdminRole({
                      key: roleKey.trim().toUpperCase(),
                      name: roleName.trim(),
                      permissions: rolePerms
                        .split(",")
                        .map((p) => p.trim())
                        .filter(Boolean),
                    });
                    setRoleKey("");
                    setRoleName("");
                  },
                  "Custom admin role created."
                );
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
            >
              <input
                type="text"
                required
                value={roleKey}
                onChange={(e) => setRoleKey(e.target.value)}
                placeholder="ROLE_KEY (e.g. FINANCE_OPS)"
                className="rounded-xl border border-white/15 bg-[#171717] px-3 py-2 text-xs font-mono text-white"
              />
              <input
                type="text"
                required
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="Display Name"
                className="rounded-xl border border-white/15 bg-[#171717] px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={rolePerms}
                onChange={(e) => setRolePerms(e.target.value)}
                placeholder="Permissions (comma-separated)"
                className="rounded-xl border border-white/15 bg-[#171717] px-3 py-2 text-xs font-mono text-white"
              />
              <button
                type="submit"
                disabled={busyKey === "create-role"}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Role</span>
              </button>
            </form>

            <div className="space-y-2">
              {roles.map((r) => {
                const perms = toStringList(r.permissions);
                return (
                  <div
                    key={r.key}
                    className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {safeText(r.name, r.key)}{" "}
                        <span className="text-[#9ee04a]">({r.key})</span>
                      </p>
                      <p className="text-[11px] text-white/55">
                        {perms.join(", ") || "No explicit permissions listed"}
                      </p>
                    </div>
                    {!r.isSystem && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `edit-role-${r.key}`}
                          onClick={() =>
                            void runAction(
                              `edit-role-${r.key}`,
                              () =>
                                updateAdminRole(r.key, {
                                  name: safeText(r.name, r.key),
                                  permissions: perms,
                                }),
                              `Role ${r.key} synced.`
                            )
                          }
                          className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white/80 disabled:opacity-50"
                        >
                          Sync
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `del-role-${r.key}`}
                          onClick={() =>
                            void runAction(
                              `del-role-${r.key}`,
                              () => deleteAdminRole(r.key),
                              `Role ${r.key} deleted.`
                            )
                          }
                          className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
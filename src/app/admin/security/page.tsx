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
import { ApiError } from "@/lib/api-client";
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
  permissions?: string[];
  isSystem?: boolean;
}

interface AdminAccountItem {
  id: string;
  email?: string;
  fullName?: string;
  roleKeys?: string[];
  roles?: string[];
  isActive?: boolean;
  mfaEnabled?: boolean;
}

interface SecondApprovalItem {
  id: string;
  type?: string;
  summary?: string;
  requestedBy?: string;
  status: string;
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
    loadAll();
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
      setBannerErr(err instanceof ApiError ? err.message : "Action failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          Dual-Control Governance & RBAC
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">
          Security, Roles & Second-Approvals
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
          <span>Loading RBAC & dual-control queues...</span>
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
                  const st = (ap.status || "PENDING").toUpperCase();
                  return (
                    <div
                      key={ap.id}
                      className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
                    >
                      <div>
                        <p className="font-bold text-white">
                          {ap.type || "SENSITIVE_ACTION"} • {ap.summary || ap.id}
                        </p>
                        {ap.requestedBy && (
                          <p className="text-[11px] text-white/55">
                            Requested by: {ap.requestedBy}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white/5 px-2 py-1 text-[10px] font-bold uppercase text-[#9ee04a]">
                          {st}
                        </span>
                        {st === "PENDING" && (
                          <>
                            <button
                              type="button"
                              disabled={busyKey === `ap-${ap.id}`}
                              onClick={() =>
                                runAction(
                                  `ap-${ap.id}`,
                                  () =>
                                    decideAdminApproval(ap.id, {
                                      decision: "APPROVE",
                                    }),
                                  "Second approval granted."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `ap-${ap.id}`}
                              onClick={() =>
                                runAction(
                                  `ap-${ap.id}`,
                                  () =>
                                    decideAdminApproval(ap.id, {
                                      decision: "REJECT",
                                    }),
                                  "Second approval rejected."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300"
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
                runAction(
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Grant Admin</span>
              </button>
            </form>

            <div className="space-y-2">
              {admins.map((adm) => {
                const active = adm.isActive !== false;
                const assignedRoles = adm.roleKeys || adm.roles || [];
                return (
                  <div
                    key={adm.id}
                    className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {adm.fullName || adm.email || adm.id}
                      </p>
                      <p className="text-[11px] text-white/55">
                        Roles: {assignedRoles.join(", ") || "ADMIN"} •{" "}
                        {active ? "ACTIVE" : "DEACTIVATED"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `2fa-${adm.id}`,
                            () => resetAdminAccount2FA(adm.id),
                            "Admin 2FA reset; they must re-enrol on next login."
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold uppercase text-amber-300"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Reset 2FA</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `toggle-adm-${adm.id}`,
                            () =>
                              updateAdminAccount(adm.id, {
                                isActive: !active,
                              }),
                            active ? "Admin deactivated." : "Admin reactivated."
                          )
                        }
                        className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white"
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
              Admin Roles & Permissions ({roles.length})
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!roleKey.trim() || !roleName.trim()) return;
                runAction(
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
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Role</span>
              </button>
            </form>

            <div className="space-y-2">
              {roles.map((r) => (
                <div
                  key={r.key}
                  className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                >
                  <div>
                    <p className="font-bold text-white">
                      {r.name} <span className="text-[#9ee04a]">({r.key})</span>
                    </p>
                    <p className="text-[11px] text-white/55">
                      {(r.permissions || []).join(", ") || "No explicit permissions listed"}
                    </p>
                  </div>
                  {!r.isSystem && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `edit-role-${r.key}`,
                            () =>
                              updateAdminRole(r.key, {
                                name: r.name,
                                permissions: r.permissions || [],
                              }),
                            `Role ${r.key} synced.`
                          )
                        }
                        className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white/80"
                      >
                        Sync
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `del-role-${r.key}`,
                            () => deleteAdminRole(r.key),
                            `Role ${r.key} deleted.`
                          )
                        }
                        className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
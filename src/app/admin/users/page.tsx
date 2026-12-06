"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Download,
  UserCheck,
  UserX,
  Eye,
  Edit3,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  searchAdminUsers,
  exportAdminUsersCsv,
  getAdminUserDetail,
  suspendAdminUser,
  reactivateAdminUser,
  updateAdminUserName,
} from "@/lib/slotty-admin-api";
import { formatNairaFromMinor } from "@/types/api";

interface AdminUserItem {
  id: string;
  email?: string;
  phone?: string;
  fullName?: string;
  name?: string;
  role?: string;
  roles?: string[];
  status?: string;
  isSuspended?: boolean;
  createdAt?: string;
}

interface AdminUserDetail extends AdminUserItem {
  orders?: Array<{
    reference: string;
    status: string;
    totalMinor: number;
    eventTitle?: string;
    createdAt?: string;
  }>;
  recentActivity?: Array<{
    action?: string;
    createdAt?: string;
    ipAddress?: string;
  }>;
}

function toList<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.users)) return obj.users as T[];
  }
  return [];
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // User Detail Modal
  const [selectedUser, setSelectedUser] = useState<AdminUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Suspend Modal
  const [suspendTarget, setSuspendTarget] = useState<AdminUserItem | null>(null);
  const [suspendReason, setSuspendReason] = useState("");

  // NDPR Name Correction Modal
  const [renameTarget, setRenameTarget] = useState<AdminUserItem | null>(null);
  const [correctedName, setCorrectedName] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setBannerErr(null);
    try {
      const res = await searchAdminUsers({
        q: query.trim() || undefined,
        status: statusFilter || undefined,
      });
      setUsers(toList<AdminUserItem>(res));
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleInspectUser = async (userId: string) => {
    setBannerErr(null);
    setLoadingDetail(true);
    setSelectedUser({ id: userId });
    try {
      const detail = await getAdminUserDetail(userId);
      setSelectedUser((detail as AdminUserDetail) || { id: userId });
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not load user profile.");
      setSelectedUser(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleExportCsv = async () => {
    setBannerErr(null);
    setBusyKey("export");
    try {
      await exportAdminUsersCsv();
      setBannerMsg("User directory CSV downloaded (audit-logged).");
    } catch (err) {
      setBannerErr(err instanceof Error ? err.message : "CSV export failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget || !suspendReason.trim()) return;
    setBannerErr(null);
    setBusyKey(`suspend-${suspendTarget.id}`);
    try {
      await suspendAdminUser(suspendTarget.id, suspendReason.trim());
      setBannerMsg(`Account ${suspendTarget.email || suspendTarget.id} suspended.`);
      setSuspendTarget(null);
      setSuspendReason("");
      await loadUsers();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Suspension failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleReactivate = async (user: AdminUserItem) => {
    setBannerErr(null);
    setBusyKey(`reactivate-${user.id}`);
    try {
      await reactivateAdminUser(user.id);
      setBannerMsg(`Account ${user.email || user.id} reactivated.`);
      await loadUsers();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Reactivation failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !correctedName.trim()) return;
    setBannerErr(null);
    setBusyKey(`rename-${renameTarget.id}`);
    try {
      await updateAdminUserName(renameTarget.id, correctedName.trim());
      setBannerMsg("User legal name updated.");
      setRenameTarget(null);
      setCorrectedName("");
      await loadUsers();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Name update failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Identity & Account Governance
          </p>
          <h1 className="text-2xl font-black tracking-tight mt-0.5">Users Directory</h1>
        </div>

        <button
          type="button"
          disabled={busyKey === "export"}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{busyKey === "export" ? "Exporting..." : "Export Users CSV"}</span>
        </button>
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

      {/* Search & Filter */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadUsers();
        }}
        className="flex flex-wrap gap-3 rounded-2xl border border-white/15 bg-[#0f0f0f] p-4"
      >
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-3.5 w-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, phone, or user ID..."
            className="w-full rounded-xl border border-white/15 bg-[#171717] pl-9 pr-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#171717] px-3 py-2 text-xs font-mono text-white"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>

        <button
          type="submit"
          className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
        >
          Search
        </button>
      </form>

      {/* Users Table */}
      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading user accounts...</span>
          </div>
        ) : users.length === 0 ? (
          <p className="py-10 text-center text-xs font-mono text-white/55">
            No user accounts matched your search.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {users.map((u) => {
                  const displayName = u.fullName || u.name || "Unnamed User";
                  const suspended =
                    Boolean(u.isSuspended) ||
                    (u.status || "").toUpperCase() === "SUSPENDED";
                  return (
                    <tr key={u.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-white">{displayName}</div>
                        <div className="text-[11px] text-white/55">
                          {u.email || u.phone || u.id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-white/75">
                        {u.roles?.join(", ") || u.role || "ATTENDEE"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            suspended
                              ? "border border-rose-500/40 bg-rose-500/15 text-rose-300"
                              : "border border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]"
                          }`}
                        >
                          {suspended ? "SUSPENDED" : u.status || "ACTIVE"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleInspectUser(u.id)}
                            title="Inspect Profile & Orders"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:border-[#9ee04a] px-2.5 py-1.5 text-[11px] font-bold uppercase text-white"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#9ee04a]" />
                            <span>Inspect</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setRenameTarget(u);
                              setCorrectedName(displayName);
                            }}
                            title="Correct Name (NDPR)"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:border-white/35 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white/80"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Name</span>
                          </button>

                          {suspended ? (
                            <button
                              type="button"
                              disabled={busyKey === `reactivate-${u.id}`}
                              onClick={() => handleReactivate(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-2.5 py-1.5 text-[11px] font-bold uppercase text-[#9ee04a]"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Reactivate</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSuspendTarget(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              <span>Suspend</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Profile & Order History Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Audit-Logged User Profile</h3>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="rounded-lg p-1.5 text-white/60 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
                <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
                <span>Loading order history & activity...</span>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-white/10 bg-[#171717] p-4 space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-white/50">USER ID</span>
                    <span>{selectedUser.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">NAME</span>
                    <span className="font-bold">
                      {selectedUser.fullName || selectedUser.name || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">EMAIL</span>
                    <span>{selectedUser.email || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">PHONE</span>
                    <span>{selectedUser.phone || "—"}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-mono uppercase text-[#9ee04a]">
                    Order History ({selectedUser.orders?.length || 0})
                  </h4>
                  {!selectedUser.orders || selectedUser.orders.length === 0 ? (
                    <p className="text-xs text-white/50">No orders on record.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedUser.orders.map((ord) => (
                        <div
                          key={ord.reference}
                          className="rounded-lg border border-white/10 bg-[#171717] px-3 py-2 flex justify-between text-xs font-mono"
                        >
                          <span>
                            {ord.reference} • {ord.eventTitle || "Order"}
                          </span>
                          <span className="text-[#9ee04a]">
                            {formatNairaFromMinor(ord.totalMinor || 0)} ({ord.status})
                          </span>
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

      {/* Suspend Account Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSuspend}
            className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-rose-300">Suspend Account</h3>
            <p className="text-xs text-white/70">
              Suspending{" "}
              <strong className="text-white">
                {suspendTarget.email || suspendTarget.id}
              </strong>{" "}
              immediately revokes all active login sessions.
            </p>
            <textarea
              rows={3}
              required
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Audit reason for suspension..."
              className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `suspend-${suspendTarget.id}`}
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-mono font-extrabold uppercase text-white"
              >
                Confirm Suspend
              </button>
            </div>
          </form>
        </div>
      )}

      {/* NDPR Name Correction Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmRename}
            className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold">Correct User Name (NDPR)</h3>
            <input
              type="text"
              required
              value={correctedName}
              onChange={(e) => setCorrectedName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `rename-${renameTarget.id}`}
                className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
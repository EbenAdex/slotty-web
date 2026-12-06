"use client";

import React, { useState } from "react";
import {
  ShieldCheck,
  KeyRound,
  MonitorSmartphone,
  LogOut,
  Lock,
  UserCog,
} from "lucide-react";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { maskEmail, ROLE_PERMISSIONS, StaffRole } from "@/components/admin/admin-types";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

interface StaffMember {
  id: string;
  fullName: string;
  email: string;
  role: StaffRole;
  totpEnabled: boolean;
  lastActiveAt: string;
}

interface AdminSessionRecord {
  id: string;
  staffName: string;
  staffEmail: string;
  device: string;
  ipRegion: string;
  mfaVerified: boolean;
  expiresAt: string;
  isCurrent?: boolean;
}

export default function AdminTeamAndSecurityPage() {
  const {
    adminName,
    adminEmail,
    staffRole,
    canAccessSection,
    openActionModal,
    recordAudit,
    notifySuccess,
  } = useAdminConsole();

  const [staffList, setStaffList] = useState<StaffMember[]>([
    {
      id: "stf-1",
      fullName: adminName,
      email: adminEmail,
      role: "SUPER_ADMIN",
      totpEnabled: true,
      lastActiveAt: new Date().toISOString(),
    },
    {
      id: "stf-2",
      fullName: "Ngozi Eze",
      email: "ngozi.finance@slotty.africa",
      role: "FINANCE",
      totpEnabled: true,
      lastActiveAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
    },
    {
      id: "stf-3",
      fullName: "Seyi Ogunleye",
      email: "seyi.support@slotty.africa",
      role: "SUPPORT",
      totpEnabled: true,
      lastActiveAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
    },
    {
      id: "stf-4",
      fullName: "Amina Yusuf",
      email: "amina.trust@slotty.africa",
      role: "MODERATOR",
      totpEnabled: false,
      lastActiveAt: new Date(Date.now() - 3600 * 1000 * 18).toISOString(),
    },
  ]);

  const [sessions, setSessions] = useState<AdminSessionRecord[]>([
    {
      id: "sess-current",
      staffName: adminName,
      staffEmail: adminEmail,
      device: "Chrome on Windows • Current Session",
      ipRegion: "Lagos, NG",
      mfaVerified: true,
      expiresAt: new Date(Date.now() + 3600 * 1000 * 11).toISOString(),
      isCurrent: true,
    },
    {
      id: "sess-fin-01",
      staffName: "Ngozi Eze",
      staffEmail: "ngozi.finance@slotty.africa",
      device: "Safari on macOS",
      ipRegion: "Lagos, NG",
      mfaVerified: true,
      expiresAt: new Date(Date.now() + 3600 * 1000 * 6).toISOString(),
    },
  ]);

  if (!canAccessSection("security")) {
    return (
      <TicketCard variant="dark" perforated={false}>
        <div className="flex items-center gap-3 font-mono text-xs text-rose-300">
          <Lock className="h-5 w-5 shrink-0" />
          <span>
            Only <strong>SUPER_ADMIN</strong> operators can manage staff roles, 2FA policies, and
            active sessions.
          </span>
        </div>
      </TicketCard>
    );
  }

  const handleRoleChange = (member: StaffMember, nextRole: StaffRole) => {
    if (member.role === nextRole) return;
    openActionModal({
      title: `Change Staff Role • ${member.fullName}`,
      description: `Update ${maskEmail(member.email)} from ${member.role} to ${nextRole}.`,
      confirmLabel: `Assign ${nextRole}`,
      tone: "danger",
      requireNote: true,
      requireRiskConfirmation: nextRole === "SUPER_ADMIN",
      riskConfirmationText:
        "Granting SUPER_ADMIN gives full access to payouts, fees, privacy, and staff roles.",
      onConfirm: async (note) => {
        setStaffList((prev) =>
          prev.map((s) => (s.id === member.id ? { ...s, role: nextRole } : s))
        );
        recordAudit({
          action: "STAFF_ROLE_UPDATED",
          entityType: "STAFF",
          entityId: member.id,
          entityLabel: `${member.fullName} (${maskEmail(member.email)})`,
          beforeValue: member.role,
          afterValue: nextRole,
          note,
        });
        notifySuccess(`Updated ${member.fullName} to ${nextRole}.`);
      },
    });
  };

  const handleRevokeSession = (sess: AdminSessionRecord) => {
    openActionModal({
      title: `Revoke Admin Session • ${sess.staffName}`,
      description: `${sess.device} (${sess.ipRegion}). Immediately invalidates the 12-hour 2FA JWT.`,
      confirmLabel: "Revoke Session",
      tone: "danger",
      requireNote: true,
      onConfirm: async (note) => {
        setSessions((prev) => prev.filter((item) => item.id !== sess.id));
        recordAudit({
          action: "ADMIN_SESSION_REVOKED",
          entityType: "SESSION",
          entityId: sess.id,
          entityLabel: `${sess.staffName} • ${sess.device}`,
          beforeValue: "ACTIVE",
          afterValue: "REVOKED",
          note,
        });
        notifySuccess(`Session ${sess.id} revoked.`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            RBAC, Mandatory TOTP 2FA &amp; Session Controls
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-black uppercase">Team &amp; Security</h1>
            <MockTag label="Staff RBAC Endpoint Needed" />
          </div>
        </div>
      </div>

      {/* Mandatory 2FA Status Banner */}
      <TicketCard variant="paper">
        <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-xs">
          <div className="flex items-center gap-3">
            <KeyRound className="h-6 w-6 text-black shrink-0" />
            <div>
              <p className="font-extrabold uppercase text-black">
                Hardware / App TOTP 2FA Enforced for All Admins
              </p>
              <p className="text-black/75">
                Admin JWT sessions expire after 12 hours and require re-verification via{" "}
                <code>/api/v1/auth/mfa/verify</code>.
              </p>
            </div>
          </div>
          <StatusBadge status="2FA Policy: Mandatory" tone="success" />
        </div>
      </TicketCard>

      {/* Role Scope Overview */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 font-mono text-xs">
        {(Object.keys(ROLE_PERMISSIONS) as StaffRole[]).map((roleKey) => (
          <div
            key={roleKey}
            className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-4 space-y-1.5"
          >
            <p className="font-extrabold text-[#9ee04a]">{roleKey}</p>
            <p className="text-[11px] text-white/65">
              Accesses {ROLE_PERMISSIONS[roleKey].length} of 12 console sections (
              {ROLE_PERMISSIONS[roleKey].slice(0, 3).join(", ")}...)
            </p>
          </div>
        ))}
      </div>

      {/* Staff List */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 font-mono text-xs font-extrabold uppercase text-white">
          <UserCog className="h-4 w-4 text-[#9ee04a]" />
          <span>Authorized Operations Staff ({staffList.length})</span>
        </div>

        {staffList.map((member) => (
          <TicketCard key={member.id} variant="dark">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center font-mono text-xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={member.role} tone="neutral" />
                  <StatusBadge
                    status={member.totpEnabled ? "2FA Enrolled" : "2FA Pending Setup"}
                    tone={member.totpEnabled ? "success" : "danger"}
                  />
                </div>
                <h2 className="text-sm font-extrabold text-white">{member.fullName}</h2>
                <p className="text-white/65">
                  {maskEmail(member.email)} • Last active:{" "}
                  {new Date(member.lastActiveAt).toLocaleString()}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor={`staff-role-${member.id}`} className="sr-only">
                  Assign role for {member.fullName}
                </label>
                <select
                  id={`staff-role-${member.id}`}
                  value={member.role}
                  onChange={(e) => handleRoleChange(member, e.target.value as StaffRole)}
                  className="min-h-[44px] rounded-xl border border-white/20 bg-[#161616] px-3 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
                >
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  <option value="FINANCE">FINANCE</option>
                  <option value="SUPPORT">SUPPORT</option>
                  <option value="MODERATOR">MODERATOR</option>
                </select>
              </div>
            </div>
          </TicketCard>
        ))}
      </section>

      {/* Active Sessions */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 font-mono text-xs font-extrabold uppercase text-white">
          <MonitorSmartphone className="h-4 w-4 text-[#9ee04a]" />
          <span>Active 2FA Admin Sessions ({sessions.length})</span>
        </div>

        {sessions.map((sess) => (
          <TicketCard key={sess.id} variant="dark">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center font-mono text-xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status={sess.mfaVerified ? "2FA Verified" : "Unverified"}
                    tone="success"
                  />
                  <span className="text-white/55">{sess.ipRegion}</span>
                </div>
                <p className="font-bold text-white">{sess.device}</p>
                <p className="text-white/65">
                  {sess.staffName} ({maskEmail(sess.staffEmail)}) • Expires:{" "}
                  {new Date(sess.expiresAt).toLocaleTimeString()}
                </p>
              </div>

              {!sess.isCurrent && (
                <button
                  type="button"
                  onClick={() => handleRevokeSession(sess)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 font-bold uppercase text-rose-300 hover:bg-rose-500/20"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Revoke</span>
                </button>
              )}
            </div>
          </TicketCard>
        ))}
      </section>
    </div>
  );
}
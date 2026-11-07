"use client";

import { useState } from "react";
import { Users, UserPlus, Shield, Mail, Trash2, CheckCircle2, XCircle, Loader2, KeyRound } from "lucide-react";
import { Organization, OrgRole, OrgMember, PendingInvite } from "@/lib/orgsStore";
import { formatDate } from "@/lib/utils";

interface OrganizationTeamManagerProps {
  initialOrg: Organization;
}

const ROLE_DESCRIPTIONS: Record<OrgRole, { label: string; desc: string; color: string }> = {
  OWNER: { label: "Owner", desc: "Full organization ownership, billing, and deletion rights.", color: "bg-purple-100 text-purple-800" },
  ADMIN: { label: "Admin", desc: "Can manage all events, team invites, and capacity expansion requests.", color: "bg-emerald-100 text-emerald-800" },
  EVENT_MANAGER: { label: "Event Manager", desc: "Can create, edit, and publish events and ticket tiers.", color: "bg-blue-100 text-blue-800" },
  GATE_SCANNER: { label: "Gate Scanner", desc: "Restricted access to Gate Check-In Scanner app only.", color: "bg-amber-100 text-amber-800" },
  FINANCE: { label: "Finance", desc: "Access to revenue reports, payout settlements, and NIBSS bank settings.", color: "bg-slate-100 text-slate-800" },
};

export function OrganizationTeamManager({ initialOrg }: OrganizationTeamManagerProps) {
  const [org, setOrg] = useState<Organization>(initialOrg);
  const [inviteEmail, setInviteEmail] = useState("");
  const [selectedRole, setSelectedRole] = useState<OrgRole>("EVENT_MANAGER");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "SUCCESS" | "ERROR"; msg: string } | null>(null);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/orgs/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: selectedRole }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setOrg((prev) => ({
          ...prev,
          invites: [data.data, ...prev.invites],
        }));
        setFeedback({ type: "SUCCESS", msg: data.message });
        setInviteEmail("");
      } else {
        setFeedback({ type: "ERROR", msg: data.message || "Failed to issue invitation." });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateRole = async (memberId: string, newRole: OrgRole) => {
    try {
      const res = await fetch("/api/v1/orgs/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, newRole }),
      });

      const data = await res.json();
      if (data.success) {
        setOrg((prev) => ({
          ...prev,
          members: prev.members.map((m) => (m.id === memberId ? { ...m, role: newRole } : m)),
        }));
        setFeedback({ type: "SUCCESS", msg: data.message });
      }
    } catch {
      setFeedback({ type: "ERROR", msg: "Role update failed." });
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!confirm("Are you sure you want to remove this staff member from the organization?")) return;

    try {
      const res = await fetch(`/api/v1/orgs/members?memberId=${memberId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setOrg((prev) => ({
          ...prev,
          members: prev.members.filter((m) => m.id !== memberId),
        }));
        setFeedback({ type: "SUCCESS", msg: "Staff member removed." });
      }
    } catch {
      setFeedback({ type: "ERROR", msg: "Removal failed." });
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      const res = await fetch(`/api/v1/orgs/members?inviteId=${inviteId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setOrg((prev) => ({
          ...prev,
          invites: prev.invites.filter((i) => i.id !== inviteId),
        }));
        setFeedback({ type: "SUCCESS", msg: "Invitation revoked." });
      }
    } catch {
      setFeedback({ type: "ERROR", msg: "Revocation failed." });
    }
  };

  return (
    <div className="space-y-8">
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between ${
            feedback.type === "SUCCESS"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "SUCCESS" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-rose-600" />}
            <span>{feedback.msg}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
            ×
          </button>
        </div>
      )}

      {/* Invite Team Member Form */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
          <UserPlus className="h-5 w-5 text-emerald-600" />
          <div>
            <h3 className="font-bold text-slate-900 text-base">Invite Team Member</h3>
            <p className="text-xs text-slate-500">
              Grant staff access to event management, gate scanning, or financial payouts.
            </p>
          </div>
        </div>

        <form onSubmit={handleSendInvite} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5 sm:col-span-1">
            <label className="text-xs font-semibold text-slate-700">Staff Email Address</label>
            <input
              type="email"
              placeholder="colleague@slotty.africa"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              required
            />
          </div>

          <div className="space-y-1.5 sm:col-span-1">
            <label className="text-xs font-semibold text-slate-700">Role Permission</label>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as OrgRole)}
              className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="ADMIN">Admin (Full Control)</option>
              <option value="EVENT_MANAGER">Event Manager (Events & Tiers)</option>
              <option value="GATE_SCANNER">Gate Scanner (QR Check-In Only)</option>
              <option value="FINANCE">Finance (Payouts & Reports)</option>
            </select>
          </div>

          <div className="flex items-end sm:col-span-1">
            <button
              type="submit"
              disabled={isSubmitting || !inviteEmail.trim()}
              className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Mail className="h-3.5 w-3.5" />
                  <span>Send Staff Invite</span>
                </>
              )}
            </button>
          </div>
        </form>

        <p className="text-[11px] text-slate-400 bg-slate-50 p-3 rounded-xl border border-slate-100">
          <strong>Role Summary:</strong> {ROLE_DESCRIPTIONS[selectedRole].desc}
        </p>
      </div>

      {/* Active Team Members Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Active Staff Members ({org.members.length})</h3>
            <p className="text-xs text-slate-500">Manage member permission levels and organization access.</p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {org.members.map((member) => (
            <div key={member.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors text-xs">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-slate-100 text-slate-700 font-bold text-sm flex items-center justify-center border border-slate-200">
                  {member.fullName.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-slate-900 text-sm">{member.fullName}</h4>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ROLE_DESCRIPTIONS[member.role].color}`}>
                      {ROLE_DESCRIPTIONS[member.role].label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{member.email} • Joined {formatDate(member.joinedAt)}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 self-end sm:self-auto">
                {member.role !== "OWNER" ? (
                  <>
                    <select
                      value={member.role}
                      onChange={(e) => handleUpdateRole(member.id, e.target.value as OrgRole)}
                      className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    >
                      <option value="ADMIN">Admin</option>
                      <option value="EVENT_MANAGER">Event Manager</option>
                      <option value="GATE_SCANNER">Gate Scanner</option>
                      <option value="FINANCE">Finance</option>
                    </select>

                    <button
                      onClick={() => handleRemoveMember(member.id)}
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Remove Member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                    <Shield className="h-3.5 w-3.5 text-purple-600" /> Primary Owner
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pending Invitations Table */}
      {org.invites.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-base">Pending Invitations ({org.invites.length})</h3>
            <p className="text-xs text-slate-500">Staff invitations awaiting account setup.</p>
          </div>

          <div className="divide-y divide-slate-100">
            {org.invites.map((invite) => (
              <div key={invite.id} className="p-5 flex items-center justify-between gap-4 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{invite.email}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ROLE_DESCRIPTIONS[invite.role].color}`}>
                      {ROLE_DESCRIPTIONS[invite.role].label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Invited {formatDate(invite.invitedAt)} by {invite.invitedBy}</p>
                </div>

                <button
                  onClick={() => handleRevokeInvite(invite.id)}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 px-3 py-1.5 rounded-lg transition-colors"
                >
                  Revoke Invite
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
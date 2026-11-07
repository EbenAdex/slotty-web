"use client";

import { useState } from "react";
import Image from "next/image";
import { FolderKanban, Plus, Check, ArrowRightLeft, Sparkles, Building2, Loader2 } from "lucide-react";
import { Workspace } from "@/lib/workspacesStore";
import { formatCurrency, formatDate } from "@/lib/utils";

interface WorkspaceManagerProps {
  initialActive: Workspace;
  initialWorkspaces: Workspace[];
}

export function WorkspaceManager({ initialActive, initialWorkspaces }: WorkspaceManagerProps) {
  const [activeWs, setActiveWs] = useState<Workspace>(initialActive);
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialWorkspaces);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [newWsTagline, setNewWsTagline] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const handleSwitchWorkspace = async (id: string) => {
    if (id === activeWs.id || switchingId) return;
    setSwitchingId(id);

    try {
      const res = await fetch("/api/v1/workspaces", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: id }),
      });

      const data = await res.json();
      if (data.success) {
        setActiveWs(data.data);
      }
    } finally {
      setSwitchingId(null);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/v1/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newWsName, tagline: newWsTagline }),
      });

      const data = await res.json();
      if (data.success) {
        setWorkspaces((prev) => [...prev, data.data]);
        setActiveWs(data.data);
        setIsModalOpen(false);
        setNewWsName("");
        setNewWsTagline("");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Active Workspace Header Card */}
      <div className="bg-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl space-y-6 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 rounded-2xl overflow-hidden bg-slate-800 border-2 border-emerald-500/40 flex-shrink-0">
              <Image src={activeWs.logoUrl} alt={activeWs.name} fill className="object-cover" sizes="64px" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                  Active Sub-Account
                </span>
                {activeWs.isDefault && (
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-2.5 py-0.5 rounded-full">
                    Primary Brand
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-black tracking-tight text-white mt-1">{activeWs.name}</h2>
              <p className="text-xs text-slate-400">{activeWs.tagline}</p>
            </div>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-5 rounded-xl text-xs transition-colors self-start sm:self-auto shadow-lg"
          >
            <Plus className="h-4 w-4" />
            <span>Create Sub-Account</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800 text-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Brand Slug</span>
            <strong className="font-mono text-emerald-400">{activeWs.slug}</strong>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Hosted Events</span>
            <strong className="text-white">{activeWs.eventsCount} Events</strong>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Gross Sales</span>
            <strong className="text-white">{formatCurrency(activeWs.totalRevenue)}</strong>
          </div>
        </div>
      </div>

      {/* Workspace Switcher Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Available Organizer Brands ({workspaces.length})</h3>
            <p className="text-xs text-slate-500">
              Switch context between different client sub-accounts and event organizer identities.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWs.id;
            const isSwitching = switchingId === ws.id;

            return (
              <div
                key={ws.id}
                onClick={() => handleSwitchWorkspace(ws.id)}
                className={`p-5 rounded-2xl border transition-all cursor-pointer space-y-4 relative ${
                  isActive
                    ? "bg-emerald-50/50 border-emerald-500 shadow-sm ring-2 ring-emerald-500/20"
                    : "bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="relative h-12 w-12 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
                      <Image src={ws.logoUrl} alt={ws.name} fill className="object-cover" sizes="48px" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm truncate max-w-[150px]">{ws.name}</h4>
                      <p className="text-[11px] text-slate-500 truncate max-w-[150px]">{ws.slug}</p>
                    </div>
                  </div>

                  {isActive ? (
                    <span className="h-6 w-6 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  ) : isSwitching ? (
                    <Loader2 className="h-5 w-5 text-emerald-600 animate-spin flex-shrink-0" />
                  ) : (
                    <span className="p-1 text-slate-400 hover:text-slate-600">
                      <ArrowRightLeft className="h-4 w-4" />
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 line-clamp-2">{ws.tagline}</p>

                <div className="pt-3 border-t border-slate-100 flex justify-between items-center text-[11px] text-slate-500">
                  <span>{ws.eventsCount} Events</span>
                  <strong className="text-slate-900 font-extrabold">{formatCurrency(ws.totalRevenue)}</strong>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create Workspace Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-5 w-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">New Sub-Account Workspace</h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                ×
              </button>
            </div>

            <form onSubmit={handleCreateWorkspace} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Sub-Account Brand Name</label>
                <input
                  type="text"
                  placeholder="e.g. Abuja Tech Conclave"
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Brand Tagline / Description</label>
                <input
                  type="text"
                  placeholder="e.g. Annual Tech Conference & Product Launch Exhibitions"
                  value={newWsTagline}
                  onChange={(e) => setNewWsTagline(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !newWsName.trim()}
                className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Create & Switch Workspace</span>}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
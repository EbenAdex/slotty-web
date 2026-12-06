"use client";

import React, { useState, useMemo } from "react";
import { ScrollText, Lock, Download } from "lucide-react";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { StatusBadge, TicketCard } from "@/components/admin/TicketCard";

export default function AdminAuditLogPage() {
  const { auditLogs, searchQuery } = useAdminConsole();

  const [actorFilter, setActorFilter] = useState("ALL");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");

  const distinctActors = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.actorName))),
    [auditLogs]
  );

  const distinctActions = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))),
    [auditLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (actorFilter !== "ALL" && entry.actorName !== actorFilter) return false;
      if (actionFilter !== "ALL" && entry.action !== actionFilter) return false;
      if (dateFilter && !entry.createdAt.startsWith(dateFilter)) return false;
      if (!q) return true;
      return (
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.entityLabel.toLowerCase().includes(q) ||
        (entry.note && entry.note.toLowerCase().includes(q))
      );
    });
  }, [auditLogs, actorFilter, actionFilter, dateFilter, searchQuery]);

  const handleExportCsv = () => {
    const header = [
      "Timestamp",
      "Actor",
      "Role",
      "Action",
      "Entity",
      "Before",
      "After",
      "Note",
    ].join(",");
    const rows = filteredLogs.map((e) =>
      [
        e.createdAt,
        `"${e.actorName.replace(/"/g, '""')}"`,
        e.actorRole,
        e.action,
        `"${e.entityLabel.replace(/"/g, '""')}"`,
        `"${(e.beforeValue || "").replace(/"/g, '""')}"`,
        `"${(e.afterValue || "").replace(/"/g, '""')}"`,
        `"${(e.note || "").replace(/"/g, '""')}"`,
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `slotty-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Append-Only Governance Trail
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase">
            Immutable Audit Log ({filteredLogs.length})
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-mono text-xs text-white/70">
            <Lock className="h-3.5 w-3.5 text-[#9ee04a]" />
            <span>Read-Only • Cannot Be Deleted</span>
          </span>

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#9ee04a]/50 bg-[#9ee04a]/10 px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#9ee04a] hover:bg-[#9ee04a] hover:text-black"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/15 bg-[#0f0f0f] p-4 sm:grid-cols-3 font-mono text-xs">
        <div>
          <label htmlFor="audit-filter-actor" className="mb-1 block text-white/60">
            Filter by Person
          </label>
          <select
            id="audit-filter-actor"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#161616] px-3 text-base text-white"
          >
            <option value="ALL">All Staff &amp; System Actors</option>
            {distinctActors.map((actor) => (
              <option key={actor} value={actor}>
                {actor}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-filter-action" className="mb-1 block text-white/60">
            Filter by Action
          </label>
          <select
            id="audit-filter-action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#161616] px-3 text-base text-white"
          >
            <option value="ALL">All Actions</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-filter-date" className="mb-1 block text-white/60">
            Filter by Date
          </label>
          <input
            id="audit-filter-date"
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#161616] px-3 text-base text-white"
          />
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <TicketCard variant="dark" perforated={false}>
          <p className="font-mono text-xs text-white/60">
            No audit log entries match the selected filters.
          </p>
        </TicketCard>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-white/15 bg-[#0f0f0f] md:block">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-white/15 text-[11px] uppercase text-white/55">
                  <th scope="col" className="px-4 py-3.5">
                    Timestamp
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Person &amp; Role
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Target Entity
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Before → After
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Admin Note
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredLogs.map((entry) => (
                  <tr key={entry.id} className="align-top hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 whitespace-nowrap text-white/55">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-bold text-white">{entry.actorName}</p>
                      <p className="text-[10px] text-[#9ee04a]">{entry.actorRole}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={entry.action} />
                    </td>
                    <td className="px-4 py-3.5 text-white">{entry.entityLabel}</td>
                    <td className="px-4 py-3.5 text-white/70">
                      {entry.beforeValue || "—"} →{" "}
                      <strong className="text-[#9ee04a]">{entry.afterValue || "—"}</strong>
                    </td>
                    <td className="px-4 py-3.5 text-white/65">{entry.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {filteredLogs.map((entry) => (
              <TicketCard key={entry.id} variant="dark">
                <div className="space-y-1.5 font-mono text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={entry.action} />
                    <span className="text-[10px] text-white/50">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-bold text-white">{entry.entityLabel}</p>
                  <p className="text-[11px] text-white/75">
                    {entry.actorName} ({entry.actorRole})
                  </p>
                  <p className="text-[11px] text-white/70">
                    {entry.beforeValue || "—"} →{" "}
                    <strong className="text-[#9ee04a]">{entry.afterValue || "—"}</strong>
                  </p>
                  {entry.note && (
                    <p className="text-[11px] text-white/55">
                      <ScrollText className="mr-1 inline h-3 w-3" />
                      {entry.note}
                    </p>
                  )}
                </div>
              </TicketCard>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
"use client";

import React, { useState, useEffect } from "react";
import { X, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";

export interface ActionModalConfig {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "approve" | "reject" | "danger";
  requireNote?: boolean;
  noteLabel?: string;
  notePlaceholder?: string;
  requireRiskConfirmation?: boolean;
  riskConfirmationText?: string;
  onConfirm: (note: string) => Promise<void>;
}

export function ActionNoteModal({
  config,
  onClose,
}: {
  config: ActionModalConfig | null;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [confirmedRisk, setConfirmedRisk] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote("");
    setConfirmedRisk(false);
    setError(null);
    setSubmitting(false);
  }, [config]);

  if (!config) return null;

  const requireNote = config.requireNote !== false;
  const tone = config.tone || "approve";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requireNote && !note.trim()) {
      setError("Please enter an audit note explaining this decision.");
      return;
    }
    if (config.requireRiskConfirmation && !confirmedRisk) {
      setError("Please confirm this high-impact action before proceeding.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await config.onConfirm(note.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-action-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 text-white shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-dashed border-white/15 pb-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[#9ee04a]">
              Recorded in Immutable Audit Log
            </p>
            <h2
              id="admin-action-modal-title"
              className="mt-1 font-mono text-base font-extrabold uppercase"
            >
              {config.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-white/75">{config.description}</p>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 font-mono text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-action-note"
              className="mb-1.5 block font-mono text-xs font-bold uppercase text-white/80"
            >
              {config.noteLabel || "Admin Note (Required for Audit Trail)"}
            </label>
            <textarea
              id="admin-action-note"
              rows={3}
              required={requireNote}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                config.notePlaceholder || "State the reason or verification check performed..."
              }
              className="w-full rounded-xl border border-white/20 bg-[#181818] px-3.5 py-2.5 text-base text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
            />
          </div>

          {config.requireRiskConfirmation && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              <input
                type="checkbox"
                checked={confirmedRisk}
                onChange={(e) => setConfirmedRisk(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#9ee04a]"
              />
              <span>
                {config.riskConfirmationText ||
                  "I confirm I have verified the impact of this high-risk administrative change."}
              </span>
            </label>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[44px] rounded-xl border border-white/20 px-4 py-2.5 font-mono text-xs font-bold uppercase text-white/80 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-mono text-xs font-extrabold uppercase transition-colors disabled:opacity-50 ${
                tone === "approve"
                  ? "bg-[#9ee04a] text-black hover:bg-[#b2ee62]"
                  : "bg-rose-600 text-white hover:bg-rose-500"
              }`}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : tone === "approve" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <AlertTriangle className="h-4 w-4" />
              )}
              <span>{submitting ? "Processing..." : config.confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DetailDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div
        onClick={onClose}
        aria-hidden="true"
        className="flex-1"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-full w-full max-w-xl flex-col border-l border-white/15 bg-[#0c0c0c] text-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-dashed border-white/15 p-5">
          <div>
            {subtitle && (
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#9ee04a]">
                {subtitle}
              </p>
            )}
            <h2 className="mt-0.5 font-mono text-lg font-extrabold uppercase">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail panel"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:border-[#9ee04a] hover:text-[#9ee04a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">{children}</div>
      </aside>
    </div>
  );
}
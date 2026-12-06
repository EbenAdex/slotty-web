"use client";

import React from "react";

interface TicketCardProps {
  variant?: "paper" | "dark" | "lime";
  children: React.ReactNode;
  className?: string;
  perforated?: boolean;
}

/**
 * Slotty ticket card with round side notches (CSS radial-gradient mask)
 * and dashed stub aesthetic matching the brand ticket identity.
 */
export function TicketCard({
  variant = "dark",
  children,
  className = "",
  perforated = true,
}: TicketCardProps) {
  const palette =
    variant === "paper"
      ? "bg-[#cbc6c5] text-[#070707]"
      : variant === "lime"
      ? "bg-[#9ee04a] text-[#070707]"
      : "bg-[#111111] text-white border border-white/15";

  const notchMaskStyle: React.CSSProperties | undefined = perforated
    ? {
        WebkitMaskImage:
          "radial-gradient(circle 10px at 0 50%, transparent 98%, black 100%), radial-gradient(circle 10px at 100% 50%, transparent 98%, black 100%)",
        WebkitMaskComposite: "source-in",
        maskImage:
          "radial-gradient(circle 10px at 0 50%, transparent 98%, black 100%), radial-gradient(circle 10px at 100% 50%, transparent 98%, black 100%)",
        maskComposite: "intersect",
      }
    : undefined;

  return (
    <div
      style={notchMaskStyle}
      className={`relative rounded-2xl p-5 shadow-lg transition-transform ${palette} ${className}`}
    >
      {children}
    </div>
  );
}

export function StatusBadge({
  status,
  tone,
}: {
  status: string;
  tone?: "success" | "warning" | "danger" | "neutral";
}) {
  const upper = status.toUpperCase();
  const resolvedTone =
    tone ||
    (/APPROV|VERIF|PUBLISH|LIVE|ACTIVE|PAID|SETTLED|RESOLV|COMPLETE|MATCH/.test(upper)
      ? "success"
      : /PEND|REQUEST|REVIEW|HOLD|HELD|OPEN|DUE|WARN/.test(upper)
      ? "warning"
      : /REJECT|SUSPEND|CANCEL|FAIL|DISPUTE|BREACH|OVERDUE|DELETE/.test(upper)
      ? "danger"
      : "neutral");

  const styles = {
    success: "border-[#9ee04a]/50 bg-[#9ee04a]/15 text-[#9ee04a]",
    warning: "border-amber-400/50 bg-amber-400/15 text-amber-300",
    danger: "border-rose-500/50 bg-rose-500/15 text-rose-300",
    neutral: "border-white/20 bg-white/10 text-white/80",
  }[resolvedTone];

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${styles}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function MockTag({ label = "Simulated Feed" }: { label?: string }) {
  return (
    <span className="inline-flex items-center rounded border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
      {label}
    </span>
  );
}
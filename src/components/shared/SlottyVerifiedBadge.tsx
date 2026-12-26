interface SlottyVerifiedBadgeProps {
  /** "icon" for inline beside names; "tag" for dashboards & host profiles */
  variant?: "icon" | "tag";
  size?: "sm" | "md" | "lg";
  /** Optional label override for tag mode (e.g. "VERIFIED HOST") */
  label?: string;
  /** "pending" covers Vibe Check done while admin badge review is pending */
  status?: "verified" | "pending" | "unverified";
  className?: string;
}

function TicketSealIcon({
  className,
  pending,
  unverified,
}: {
  className: string;
  pending: boolean;
  unverified: boolean;
}) {
  const fill = unverified ? "#777777" : pending ? "#f59e0b" : "#9ee04a";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 22"
      fill="none"
      role="img"
      aria-label={
        unverified
          ? "Host unverified"
          : pending
            ? "Verification pending"
            : "Slotty Verified Host"
      }
      className={className}
    >
      <path
        d="M5 1H27Q31 1 31 5V8A3 3 0 0 0 31 14V17Q31 21 27 21H5Q1 21 1 17V14A3 3 0 0 0 1 8V5Q1 1 5 1Z"
        fill={fill}
      />
      <rect
        x="6"
        y="3.5"
        width="20"
        height="15"
        rx="1.8"
        stroke="#0b0b0b"
        strokeOpacity="0.32"
        strokeWidth="1"
        strokeDasharray="2 1.8"
      />
      {pending ? (
        <path
          d="M16 7.5V11.2L18.5 12.8"
          stroke="#0b0b0b"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M11 11.3L14.3 14.6L21 7.8"
          stroke="#0b0b0b"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

const ICON_SIZES = {
  sm: "h-4 w-auto",
  md: "h-5 w-auto",
  lg: "h-6 w-auto",
} as const;

const TAG_SIZES = {
  sm: {
    wrap: "text-[10px]",
    stub: "px-1.5 py-1",
    glyph: "h-3 w-3",
    body: "px-2 py-1 tracking-[0.12em]",
  },
  md: {
    wrap: "text-[11px]",
    stub: "px-2 py-1.5",
    glyph: "h-3.5 w-3.5",
    body: "px-2.5 py-1.5 tracking-[0.14em]",
  },
  lg: {
    wrap: "text-xs",
    stub: "px-2.5 py-2",
    glyph: "h-4 w-4",
    body: "px-3 py-2 tracking-[0.15em]",
  },
} as const;

export function SlottyVerifiedBadge({
  variant = "tag",
  size = "md",
  label,
  status = "verified",
  className = "",
}: SlottyVerifiedBadgeProps) {
  const pending = status === "pending";
  const unverified = status === "unverified";
  const tooltip = unverified
    ? "This host has not completed Slotty identity verification yet."
    : pending
      ? "Vibe Check completed — Slotty identity review in progress"
      : "Verified by Slotty — Contact & identity check passed";

  if (variant === "icon") {
    return (
      <span
        title={tooltip}
        className={`inline-flex shrink-0 items-center align-middle ${className}`}
      >
        <TicketSealIcon
          className={ICON_SIZES[size]}
          pending={pending}
          unverified={unverified}
        />
      </span>
    );
  }

  const s = TAG_SIZES[size];
  const displayLabel =
    label ??
    (unverified
      ? "UNVERIFIED HOST"
      : pending
        ? "VERIFICATION PENDING"
        : "SLOTTY VERIFIED");

  return (
    <span
      title={tooltip}
      className={`inline-flex shrink-0 items-stretch overflow-hidden rounded-[5px] border font-mono font-extrabold uppercase leading-none ${
        unverified
          ? "border-dashed border-white/20 bg-[#111111] text-white/55"
          : pending
          ? "border-dashed border-amber-400/70 bg-[#0b0b0b] text-amber-300"
          : "border-[#9ee04a]/80 bg-[#0b0b0b] text-[#9ee04a] shadow-[0_0_0_1px_rgba(158,224,74,0.12)]"
      } ${s.wrap} ${className}`}
    >
      <span
        className={`flex items-center justify-center border-r border-dashed border-[#0b0b0b]/60 text-[#0b0b0b] ${
          unverified ? "bg-white/20" : pending ? "bg-amber-400" : "bg-[#9ee04a]"
        } ${s.stub}`}
      >
        {unverified ? (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className={s.glyph}
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        ) : pending ? (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className={s.glyph}
            aria-hidden="true"
          >
            <circle
              cx="8"
              cy="8"
              r="5.5"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M8 5.2V8.2L10 9.4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className={s.glyph}
            aria-hidden="true"
          >
            <path
              d="M3.2 8.4L6.4 11.6L12.8 4.8"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      <span className={`flex items-center whitespace-nowrap ${s.body}`}>
        {displayLabel}
      </span>
    </span>
  );
}
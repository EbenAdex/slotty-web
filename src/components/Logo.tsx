import * as React from "react";

export function Logo({ className = "h-9 w-auto", ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 220 84"
      fill="none"
      role="img"
      aria-label="Slotty"
      className={className}
      {...props}
    >
      {/* Ticket body with transparent side notches */}
      <path
        d="M14 2H206Q218 2 218 14V32A10 10 0 0 0 218 52V70Q218 82 206 82H14Q2 82 2 70V52A10 10 0 0 0 2 32V14Q2 2 14 2Z"
        fill="#9ee04a"
      />

      {/* Inner perforated border */}
      <rect
        x="15"
        y="10"
        width="190"
        height="64"
        rx="6"
        stroke="#0b0b0b"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeDasharray="5 5"
      />

      {/* Geometric SLOTTY wordmark */}
      <g fill="#0b0b0b">
        {/* S */}
        <path d="M36 28H56V34H42V39H56V56H36V50H50V45H36V28Z" />
        {/* L */}
        <path d="M62 28H68V50H80V56H62V28Z" />
        {/* O */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M86 28H106V56H86V28ZM92 34V50H100V34H92Z"
        />
        {/* T */}
        <path d="M112 28H132V34H125V56H119V34H112V28Z" />
        {/* T */}
        <path d="M138 28H158V34H151V56H145V34H138V28Z" />
        {/* Y */}
        <path d="M164 28H170V39H178V28H184V45H177V56H171V45H164V28Z" />
      </g>
    </svg>
  );
}

export function LogoMark({ className = "h-8 w-8", ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="Slotty mark"
      className={className}
      {...props}
    >
      {/* Compact ticket body with transparent side notches */}
      <path
        d="M12 8H52Q62 8 62 18V25A7 7 0 0 0 62 39V46Q62 56 52 56H12Q2 56 2 46V39A7 7 0 0 0 2 25V18Q2 8 12 8Z"
        fill="#9ee04a"
      />

      {/* Bold S */}
      <path
        d="M39 22.5C39 19.5 35.5 18 31.5 18C26.5 18 23 20.5 23 24.5C23 28.5 26.5 30.5 32 32C37.5 33.5 41 35.5 41 39.5C41 43.5 37.5 46 32 46C27.5 46 24 44.5 23 41.5"
        stroke="#0b0b0b"
        strokeWidth="6.5"
        strokeLinecap="butt"
      />
    </svg>
  );
}
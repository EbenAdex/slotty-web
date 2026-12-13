"use client";

import { Sun, Moon } from "lucide-react";
import { useTheme, useIsMounted } from "@/lib/theme";

interface ThemeToggleProps {
  showLabel?: boolean;
  className?: string;
}

export function ThemeToggle({ showLabel = false, className = "" }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();
  const mounted = useIsMounted();

  const label = !mounted
    ? "Switch theme"
    : isDark
    ? "Switch to Light Mode"
    : "Switch to Dark Mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs font-mono text-white/80 hover:border-[#9ee04a] hover:text-[#9ee04a] transition-colors ${className}`}
    >
      {!mounted || isDark ? (
        <Sun className="h-4 w-4 text-[#9ee04a]" />
      ) : (
        <Moon className="h-4 w-4 text-[#437a0b]" />
      )}
      {showLabel && (
        <span className="uppercase tracking-wider font-semibold">
          {!mounted || isDark ? "Light Mode" : "Dark Mode"}
        </span>
      )}
    </button>
  );
}
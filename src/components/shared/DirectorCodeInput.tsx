"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, RefreshCw, X } from "lucide-react";
import {
  formatBpsPercent,
  formatMinorCurrency,
  getDirectorCodeErrorMessage,
  normalizeDirectorCode,
  validateDirectorCode,
} from "@/lib/director-codes";
import type { ValidatedDirectorCode } from "@/types/director-codes";

interface DirectorCodeInputProps {
  context: "signup" | "checkout";
  initialCode?: string;
  eventId?: string;
  subtotalMinor?: number;
  currency?: string;
  disabled?: boolean;
  className?: string;
  onValidated: (result: ValidatedDirectorCode | null) => void;
}

export function DirectorCodeInput({
  context,
  initialCode = "",
  eventId,
  subtotalMinor,
  currency = "NGN",
  disabled = false,
  className = "",
  onValidated,
}: DirectorCodeInputProps) {
  const [codeInput, setCodeInput] = useState(() =>
    normalizeDirectorCode(initialCode)
  );
  const [applied, setApplied] = useState<ValidatedDirectorCode | null>(null);
  const [appliedSubtotalMinor, setAppliedSubtotalMinor] = useState<
    number | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsRecalculate =
    context === "checkout" &&
    applied !== null &&
    subtotalMinor !== undefined &&
    appliedSubtotalMinor !== null &&
    subtotalMinor !== appliedSubtotalMinor;

  async function handleApply() {
    const normalized = normalizeDirectorCode(codeInput);
    if (normalized.length < 3) {
      setError("Enter a valid director code (at least 3 characters).");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const result = await validateDirectorCode({
        code: normalized,
        context,
        eventId,
        subtotalMinor,
        currency,
      });

      // Live API returns HTTP 200 with { valid: false, reason, message }
      if (!result.valid) {
        setApplied(null);
        setAppliedSubtotalMinor(null);
        onValidated(null);
        setError(
          result.message || "This director code is invalid, paused, or expired."
        );
        return;
      }

      setCodeInput(result.code);
      setApplied(result);
      setAppliedSubtotalMinor(subtotalMinor ?? null);
      onValidated(result);
    } catch (err: unknown) {
      setApplied(null);
      setAppliedSubtotalMinor(null);
      onValidated(null);
      setError(
        getDirectorCodeErrorMessage(err, "Could not verify director code.")
      );
    } finally {
      setLoading(false);
    }
  }

  function handleClear() {
    setCodeInput("");
    setApplied(null);
    setAppliedSubtotalMinor(null);
    setError(null);
    onValidated(null);
  }

  function handleChange(nextRaw: string) {
    const next = normalizeDirectorCode(nextRaw);
    setCodeInput(next);
    setError(null);
    if (applied && next !== applied.code) {
      setApplied(null);
      setAppliedSubtotalMinor(null);
      onValidated(null);
    }
  }

  return (
    <div
      className={`rounded-xl border border-white/10 bg-white/[0.03] p-3.5 ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          htmlFor={`director-code-${context}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80"
        >
          <KeyRound className="h-3.5 w-3.5 text-[#9ee04a]" />
          {context === "signup"
            ? "Director code (optional)"
            : "Director discount code (optional)"}
        </label>
        {applied && (
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled || loading}
            className="inline-flex items-center gap-1 text-xs text-white/50 hover:text-white disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          id={`director-code-${context}`}
          type="text"
          value={codeInput}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleApply();
            }
          }}
          placeholder="e.g. ADE-2027"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={32}
          disabled={disabled || loading}
          className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm uppercase tracking-wider text-white placeholder:text-white/30 focus:border-[#9ee04a] focus:outline-none disabled:opacity-50"
        />
        <button
          type="button"
          onClick={() => void handleApply()}
          disabled={disabled || loading || !codeInput.trim()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#9ee04a] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#b0eb63] disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : needsRecalculate ? (
            <RefreshCw className="h-3.5 w-3.5" />
          ) : null}
          {needsRecalculate ? "Recalculate" : applied ? "Re-check" : "Apply"}
        </button>
      </div>

      {!applied && !error && (
        <p className="mt-2 text-xs text-white/45">
          {context === "signup"
            ? "Links your account to a Slotty director and notifies Admin."
            : "Drops the Slotty fee from 5% to 3% when active."}
        </p>
      )}

      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}

      {applied && (
        <div className="mt-3 rounded-lg border border-[#9ee04a]/30 bg-[#9ee04a]/10 p-2.5 text-xs text-[#d6f5ab]">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9ee04a]" />
            <div className="w-full space-y-1">
              <p className="font-semibold text-[#9ee04a]">
                {applied.code} applied
                {applied.directorName ? ` — ${applied.directorName}` : ""}
              </p>

              {typeof applied.standardFeeBps === "number" &&
                typeof applied.discountedFeeBps === "number" && (
                  <p className="text-white/80">
                    Platform fee:{" "}
                    <span className="line-through opacity-60">
                      {formatBpsPercent(applied.standardFeeBps)}
                    </span>{" "}
                    →{" "}
                    <span className="font-bold text-[#9ee04a]">
                      {formatBpsPercent(applied.discountedFeeBps)}
                    </span>
                  </p>
                )}

              {context === "checkout" &&
                typeof applied.savingsMinor === "number" &&
                applied.savingsMinor > 0 && (
                  <div className="mt-1.5 space-y-0.5 border-t border-[#9ee04a]/20 pt-1.5 font-mono text-[11px] text-white/85">
                    {typeof applied.originalFeeMinor === "number" &&
                      typeof applied.discountedFeeMinor === "number" && (
                        <div className="flex justify-between">
                          <span>Slotty fee</span>
                          <span>
                            {formatMinorCurrency(
                              applied.originalFeeMinor,
                              applied.currency ?? currency
                            )}{" "}
                            →{" "}
                            <span className="text-[#9ee04a]">
                              {formatMinorCurrency(
                                applied.discountedFeeMinor,
                                applied.currency ?? currency
                              )}
                            </span>
                          </span>
                        </div>
                      )}
                    <div className="flex justify-between text-[#9ee04a]">
                      <span>Savings</span>
                      <span>
                        -
                        {formatMinorCurrency(
                          applied.savingsMinor,
                          applied.currency ?? currency
                        )}
                      </span>
                    </div>
                    {typeof applied.finalTotalMinor === "number" && (
                      <div className="flex justify-between font-bold text-white">
                        <span>Estimated total</span>
                        <span>
                          {formatMinorCurrency(
                            applied.finalTotalMinor,
                            applied.currency ?? currency
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                )}

              {context === "checkout" && applied.feeBearer === "HOST" && (
                <p className="text-[11px] text-white/70">
                  The host pays the fee on this event, so the reduced rate
                  lowers the host&apos;s commission automatically.
                </p>
              )}

              {needsRecalculate && (
                <p className="pt-1 font-medium text-amber-300">
                  Order subtotal changed — click Recalculate to update the
                  preview.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
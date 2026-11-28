"use client";

import { useRef } from "react";
import { setAssetStrategy } from "@/app/actions/data";
import { FormPending, PendingDim } from "@/components/pending";
import { cn } from "@/lib/format";
import { STRATEGIES, STRATEGY_BADGE, STRATEGY_LABEL } from "@/lib/portfolio/strategy";
import type { Strategy } from "@/lib/portfolio/types";

/** Compact fundamental/technical picker for a stock; saves on change. */
export function StrategySelect({ assetId, value, className }: { assetId: string; value: Strategy | null; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={setAssetStrategy} className={cn("inline-flex items-center gap-2", className)}>
      <input type="hidden" name="assetId" value={assetId} />
      <PendingDim>
      <select
        name="strategy"
        defaultValue={value ?? ""}
        onChange={() => ref.current?.requestSubmit()}
        aria-label="Strategy"
        className={cn(
          "min-h-9 rounded-full border-0 px-2.5 text-xs font-medium focus:ring-2 focus:ring-brand/30",
          value ? STRATEGY_BADGE[value] : "bg-surface text-muted",
        )}
      >
        <option value="">Mark strategy…</option>
        {STRATEGIES.map((s) => (
          <option key={s} value={s}>
            {STRATEGY_LABEL[s]}
          </option>
        ))}
      </select>
      </PendingDim>
      <FormPending label="" />
    </form>
  );
}

/** Two-button toggle used inside forms (transaction form, setup guide). Click the active one to clear. */
export function StrategyToggle({ value, onChange, name }: { value: Strategy | null; onChange: (v: Strategy | null) => void; name?: string }) {
  return (
    <div>
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Strategy">
        {STRATEGIES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={value === s}
            onClick={() => onChange(value === s ? null : s)}
            className={cn(
              "min-h-11 rounded-xl border px-3 text-sm font-medium transition-colors",
              value === s ? (s === "FUNDAMENTAL" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-orange-400 bg-orange-50 text-orange-700") : "border-line text-muted hover:bg-surface",
            )}
          >
            {STRATEGY_LABEL[s]}
          </button>
        ))}
      </div>
    </div>
  );
}

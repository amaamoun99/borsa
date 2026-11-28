"use client";

import { useRef } from "react";
import { FormPending, PendingDim } from "@/components/pending";
import { cn } from "@/lib/format";
import { RISK_BADGE, RISK_LEVELS, RISK_SHORT } from "@/lib/portfolio/risk";
import type { RiskLevel } from "@/lib/portfolio/types";

/** Compact risk picker that saves on change (for the user's own assets). */
export function RiskSelect({ action, id, value }: { action: (form: FormData) => Promise<void>; id: string; value: RiskLevel }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <PendingDim>
      <select
        name="riskLevel"
        defaultValue={value}
        onChange={() => ref.current?.requestSubmit()}
        aria-label="Risk level"
        className={cn("min-h-9 rounded-full border-0 px-2.5 text-xs font-medium focus:ring-2 focus:ring-brand/30", RISK_BADGE[value])}
      >
        {RISK_LEVELS.map((r) => (
          <option key={r} value={r}>
            {RISK_SHORT[r]} risk
          </option>
        ))}
      </select>
      </PendingDim>
      <FormPending label="" />
    </form>
  );
}

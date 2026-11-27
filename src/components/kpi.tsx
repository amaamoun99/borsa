import type { ReactNode } from "react";
import { cn } from "@/lib/format";

export function Kpi({ label, value, sub, tone, highlight }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-2xl border p-4 sm:p-5", highlight ? "border-brand/30 bg-brand-soft/40" : "border-line bg-white")}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cn("mt-1.5 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl", tone)}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

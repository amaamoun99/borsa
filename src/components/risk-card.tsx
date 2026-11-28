import { setRiskProfile } from "@/app/actions/data";
import { FormPending, PendingDim } from "@/components/pending";
import { Badge, Card, CardTitle } from "@/components/ui";
import { cn } from "@/lib/format";
import { RISK_BADGE, RISK_COLOR, RISK_LEVELS, RISK_SHORT } from "@/lib/portfolio/risk";
import type { RiskLevel } from "@/lib/portfolio/types";

const ORDER: Record<RiskLevel, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };

export function RiskCard({ profile, overall, shares }: { profile: RiskLevel | null; overall: RiskLevel | null; shares: Record<RiskLevel, number> }) {
  const verdict =
    !profile || !overall
      ? null
      : ORDER[overall] === ORDER[profile]
        ? { text: "Your portfolio’s risk matches your profile.", tone: "bg-brand-soft/60 text-brand-dark" }
        : ORDER[overall] > ORDER[profile]
          ? { text: "Your portfolio is riskier than your profile.", tone: "bg-amber-50 text-amber-800" }
          : { text: "Your portfolio is safer than your profile.", tone: "bg-sky-50 text-sky-800" };

  return (
    <Card>
      <CardTitle>Risk</CardTitle>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Portfolio risk</p>
          {overall ? <Badge className={cn("mt-1 text-sm", RISK_BADGE[overall])}>{RISK_SHORT[overall]}</Badge> : <p className="mt-1 text-sm text-muted">—</p>}
        </div>
        <div className="text-right">
          <p className="text-xs text-muted">Your profile</p>
          {profile ? <Badge className={cn("mt-1 text-sm", RISK_BADGE[profile])}>{RISK_SHORT[profile]}</Badge> : <p className="mt-1 text-sm text-muted">Not set</p>}
        </div>
      </div>

      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-surface">
        {RISK_LEVELS.map((r) => (
          <div key={r} style={{ width: `${shares[r] * 100}%`, background: RISK_COLOR[r] }} title={`${RISK_SHORT[r]} ${(shares[r] * 100).toFixed(1)}%`} />
        ))}
      </div>
      <ul className="mt-2 flex justify-between text-xs text-muted">
        {RISK_LEVELS.map((r) => (
          <li key={r} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: RISK_COLOR[r] }} />
            {RISK_SHORT[r]} <span className="font-medium tabular-nums text-ink">{(shares[r] * 100).toFixed(0)}%</span>
          </li>
        ))}
      </ul>

      {verdict && <p className={cn("mt-4 rounded-xl px-3 py-2 text-sm", verdict.tone)}>{verdict.text}</p>}

      <form action={setRiskProfile} className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs text-muted">{profile ? "Change your profile" : "Set your risk profile"}</p>
          <FormPending />
        </div>
        <PendingDim>
        <div className="grid grid-cols-3 gap-2">
          {RISK_LEVELS.map((r) => (
            <button
              key={r}
              name="riskProfile"
              value={r}
              className={cn(
                "min-h-10 rounded-xl border text-xs font-medium",
                profile === r ? "border-brand bg-brand-soft text-brand-dark" : "border-line text-muted hover:bg-surface",
              )}
            >
              {RISK_SHORT[r]}
            </button>
          ))}
        </div>
        </PendingDim>
      </form>
      <p className="mt-3 text-[11px] text-muted">Based on each asset’s risk level; broker cash counts as low risk.</p>
    </Card>
  );
}

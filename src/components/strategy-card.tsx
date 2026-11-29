import Link from "next/link";
import { Card, CardTitle, M } from "@/components/ui";
import { cn, fmtMoney, toneClass } from "@/lib/format";
import type { StrategyKey } from "@/lib/portfolio/load";
import { STRATEGY_COLOR, STRATEGY_HINT, STRATEGY_LABEL } from "@/lib/portfolio/strategy";

type Group = { value: number; cost: number; unrealized: number; realized: number; open: number };

/** Fundamental vs technical stocks: value, share of the portfolio and P&L for each. */
export function StrategyCard({
  groups,
  stocksValue,
  portfolioValue,
  currency,
}: {
  groups: Record<StrategyKey, Group>;
  stocksValue: number;
  portfolioValue: number;
  currency: string;
}) {
  const rows: { key: StrategyKey; label: string; hint?: string }[] = [
    { key: "FUNDAMENTAL", label: STRATEGY_LABEL.FUNDAMENTAL, hint: STRATEGY_HINT.FUNDAMENTAL },
    { key: "TECHNICAL", label: STRATEGY_LABEL.TECHNICAL, hint: STRATEGY_HINT.TECHNICAL },
    { key: "IPO", label: STRATEGY_LABEL.IPO, hint: STRATEGY_HINT.IPO },
    { key: "NONE", label: "Not marked" },
  ];
  const pct = (v: number) => (portfolioValue > 0 ? `${((v / portfolioValue) * 100).toFixed(1)}%` : "—");

  return (
    <Card>
      <CardTitle action={<Link href="/holdings" className="text-xs font-medium text-brand hover:underline">Mark stocks</Link>}>Stocks by strategy</CardTitle>
      {stocksValue === 0 && rows.every((r) => groups[r.key].realized === 0) ? (
        <p className="text-sm text-muted">No stocks yet. When you buy stocks, mark each one as fundamental (hold for years) or technical (trading).</p>
      ) : (
        <>
          <div className="flex h-3 overflow-hidden rounded-full bg-surface">
            {rows.map((r) => (
              <div key={r.key} style={{ width: `${stocksValue > 0 ? (groups[r.key].value / stocksValue) * 100 : 0}%`, background: STRATEGY_COLOR[r.key] }} />
            ))}
          </div>
          <ul className="mt-4 space-y-3">
            {rows.map((r) => {
              const g = groups[r.key];
              if ((r.key === "NONE" || r.key === "IPO") && g.value === 0 && g.realized === 0) return null;
              return (
                <li key={r.key}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <span className="size-2.5 rounded-full" style={{ background: STRATEGY_COLOR[r.key] }} />
                      <Link href={`/holdings?strategy=${r.key}`} className="hover:underline">
                        {r.label}
                      </Link>
                    </span>
                    <span className="text-right text-sm">
                      <M className="font-semibold">{fmtMoney(g.value, currency)}</M>
                      <span className="ml-1.5 text-xs text-muted">{pct(g.value)} of portfolio</span>
                    </span>
                  </div>
                  <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 pl-4.5 text-xs text-muted">
                    <span>
                      {g.open} open · {r.hint ?? "Tag them on the Holdings page"}
                    </span>
                    <span>
                      Unrealised <M className={cn("font-medium", toneClass(g.unrealized))}>{fmtMoney(g.unrealized, currency, { sign: true, compact: true })}</M>
                      {" · "}Realised <M className={cn("font-medium", toneClass(g.realized))}>{fmtMoney(g.realized, currency, { sign: true, compact: true })}</M>
                    </span>
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}

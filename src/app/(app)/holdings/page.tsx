import Link from "next/link";
import { HoldingsList } from "@/components/holdings-list";
import { Card, EmptyState, LinkButton, M, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { cn, fmtMoney, toneClass } from "@/lib/format";
import { loadPortfolio, mergedHoldings, strategyBreakdown, type StrategyKey } from "@/lib/portfolio/load";
import { STRATEGY_COLOR, STRATEGY_LABEL } from "@/lib/portfolio/strategy";

export const dynamic = "force-dynamic";

const FILTERS: { key: "ALL" | StrategyKey; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "FUNDAMENTAL", label: STRATEGY_LABEL.FUNDAMENTAL },
  { key: "TECHNICAL", label: STRATEGY_LABEL.TECHNICAL },
  { key: "IPO", label: STRATEGY_LABEL.IPO },
  { key: "NONE", label: "Not marked" },
];

export default async function HoldingsPage({ searchParams }: { searchParams: Promise<{ strategy?: string }> }) {
  const { strategy } = await searchParams;
  const filter = (FILTERS.find((f) => f.key === strategy)?.key ?? "ALL") as (typeof FILTERS)[number]["key"];
  const user = await requireUser();
  const cur = user.baseCurrency;
  const p = await loadPortfolio(user.id);
  const merged = mergedHoldings(p);
  const all = merged.filter((h) => h.quantity > 0);
  const rows = filter === "ALL" ? all : all.filter((h) => h.asset.type === "STOCK" && (h.strategy ?? "NONE") === filter);
  const breakdown = strategyBreakdown(merged);
  const g = filter === "ALL" ? null : breakdown.groups[filter];
  const accountName = new Map(p.accounts.map((a) => [a.id, a.nickname]));
  const hasStocks = all.some((h) => h.asset.type === "STOCK");

  return (
    <>
      <PageHeader
        title="Holdings"
        subtitle={
          <>
            Same asset across brokers is merged · Holdings <M>{fmtMoney(p.summary.holdingsValue, cur)}</M> · Cash <M>{fmtMoney(p.summary.cash, cur)}</M>
          </>
        }
        action={<LinkButton href="/prices" variant="secondary">Update prices</LinkButton>}
      />

      {hasStocks && (
        <>
          <nav className="mb-3 flex gap-1 overflow-x-auto" aria-label="Filter by strategy">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={f.key === "ALL" ? "/holdings" : `/holdings?strategy=${f.key}`}
                className={cn(
                  "flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-medium",
                  filter === f.key ? "bg-brand-soft text-brand-dark" : "text-muted hover:bg-surface",
                )}
              >
                {f.key !== "ALL" && <span className="size-2 rounded-full" style={{ background: STRATEGY_COLOR[f.key] }} />}
                {f.label}
              </Link>
            ))}
          </nav>
          <p className="mb-4 text-xs text-muted">
            Mark each stock as <b>Fundamental</b> (strong companies you hold for years) or <b>Technical</b> (short-term trading) using the tag next to its symbol.
          </p>
        </>
      )}

      {g && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card>
            <p className="text-xs text-muted">Value</p>
            <M className="mt-1 block font-semibold">{fmtMoney(g.value, cur)}</M>
          </Card>
          <Card>
            <p className="text-xs text-muted">Share of stocks</p>
            <p className="mt-1 font-semibold tabular-nums">{breakdown.stocksValue > 0 ? ((g.value / breakdown.stocksValue) * 100).toFixed(1) : "0.0"}%</p>
          </Card>
          <Card>
            <p className="text-xs text-muted">Unrealised P&amp;L</p>
            <M className={cn("mt-1 block font-semibold", toneClass(g.unrealized))}>{fmtMoney(g.unrealized, cur, { sign: true })}</M>
          </Card>
          <Card>
            <p className="text-xs text-muted">Realised P&amp;L</p>
            <M className={cn("mt-1 block font-semibold", toneClass(g.realized))}>{fmtMoney(g.realized, cur, { sign: true })}</M>
          </Card>
        </div>
      )}

      {rows.length === 0 ? (
        filter === "ALL" ? (
          <EmptyState title="No open positions" body="Add a buy transaction to see it here." action={<LinkButton href="/transactions/new">Add transaction</LinkButton>} />
        ) : (
          <Card className="text-sm text-muted">No open stocks in this group.</Card>
        )
      ) : (
        <Card className="p-0 sm:p-0">
          <HoldingsList
            editable
            currency={cur}
            rows={rows.map((h) => ({
              id: h.assetId,
              symbol: h.asset.symbol,
              name: h.asset.name,
              type: h.asset.type,
              risk: h.asset.riskLevel,
              strategy: h.strategy,
              quantity: h.quantity,
              avgCost: h.avgCost,
              price: h.price,
              priceDate: h.priceDate ? h.priceDate.toISOString() : null,
              value: h.marketValue,
              unrealized: h.unrealized,
              unrealizedPct: h.unrealizedPct,
              realized: h.realized,
              weight: h.weight,
              brokers: h.accounts.map((a) => accountName.get(a) ?? "").filter(Boolean),
            }))}
          />
        </Card>
      )}
    </>
  );
}

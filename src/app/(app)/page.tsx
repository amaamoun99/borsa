import Link from "next/link";
import { BrokerBars, Donut, TargetActualBars, ValueChart, type Slice } from "@/components/charts";
import { Kpi } from "@/components/kpi";
import { Card, CardTitle, EmptyState, LinkButton, M, PageHeader } from "@/components/ui";
import { DonutTabs } from "@/components/donut-tabs";
import { CashWallet } from "@/components/cash-wallet";
import { RiskCard } from "@/components/risk-card";
import { StrategyCard } from "@/components/strategy-card";
import { STRATEGY_COLOR, STRATEGY_LABEL } from "@/lib/portfolio/strategy";
import { DEFAULT_RISK, RISK_COLOR, RISK_LABEL, riskMix } from "@/lib/portfolio/risk";
import { requireUser } from "@/lib/auth";
import { ASSET_TYPE_LABEL, fmtMoney, fmtNum, fmtPct, toneClass } from "@/lib/format";
import { loadPortfolio, mergedHoldings, perAccount, strategyBreakdown } from "@/lib/portfolio/load";
import { isOwnBroker } from "@/lib/portfolio/savings";
import { allocationFor, loadActivePlan } from "@/lib/portfolio/plan";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const user = await requireUser();
  const cur = user.baseCurrency;
  const [p, plan] = await Promise.all([loadPortfolio(user.id), loadActivePlan(user.id)]);

  if (p.accounts.length === 0 || p.txs.length === 0) {
    return (
      <>
        <PageHeader title="Your portfolio" subtitle="Net deposits vs current value across all your brokers." />
        <EmptyState
          title={p.accounts.length === 0 ? "Add your first broker" : "Add your first transaction"}
          body={
            p.accounts.length === 0
              ? "Start by adding the brokers you invest with, e.g. Thndr and Telda. Then log your deposits and trades."
              : "Log a deposit, then the stocks or funds you bought. Your dashboard builds itself from there."
          }
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <LinkButton href="/onboarding">Run the setup guide</LinkButton>
              <LinkButton href={p.accounts.length === 0 ? "/accounts" : "/transactions/new"} variant="secondary">
                {p.accounts.length === 0 ? "Add broker manually" : "Add transaction"}
              </LinkButton>
            </div>
          }
        />
      </>
    );
  }

  const s = p.summary;
  // What sales and open positions don't explain: results from before tracking (adjustments), dividends and fees.
  const other = s.totalReturn - s.realized - s.unrealized;
  const brokers = perAccount(p);
  const holdings = mergedHoldings(p);
  const allocation = plan ? allocationFor(p, plan) : null;

  const byBroker: Slice[] = brokers.map((b) => ({ name: b.name, value: b.value }));
  const typeTotals = new Map<string, number>();
  for (const h of holdings) typeTotals.set(h.asset.type, (typeTotals.get(h.asset.type) ?? 0) + h.marketValue);
  if (s.cash > 0) typeTotals.set("CASH", s.cash);
  const byType: Slice[] = [...typeTotals].map(([k, v]) => ({ name: k === "CASH" ? "Broker cash" : ASSET_TYPE_LABEL[k], value: v }));
  const mix = riskMix([
    ...holdings.map((h) => ({ risk: h.asset.riskLevel ?? DEFAULT_RISK[h.asset.type], value: h.marketValue })),
    { risk: "LOW" as const, value: s.cash },
  ]);
  const byRisk: Slice[] = (["LOW", "MEDIUM", "HIGH"] as const).map((r) => ({ name: RISK_LABEL[r], value: mix.totals[r], color: RISK_COLOR[r] }));
  const strat = strategyBreakdown(holdings);
  const byStrategy: Slice[] = [
    { name: STRATEGY_LABEL.FUNDAMENTAL, value: strat.groups.FUNDAMENTAL.value, color: STRATEGY_COLOR.FUNDAMENTAL },
    { name: STRATEGY_LABEL.TECHNICAL, value: strat.groups.TECHNICAL.value, color: STRATEGY_COLOR.TECHNICAL },
    { name: STRATEGY_LABEL.IPO, value: strat.groups.IPO.value, color: STRATEGY_COLOR.IPO },
    { name: "Stocks not marked", value: strat.groups.NONE.value, color: STRATEGY_COLOR.NONE },
    { name: "Everything else", value: Math.max(0, s.marketValue - strat.stocksValue), color: "#E2E8F0" },
  ];
  const byAsset: Slice[] = [
    ...holdings.filter((h) => h.marketValue > 0).map((h) => ({ name: h.asset.symbol, value: h.marketValue })),
    ...(s.cash > 0 ? [{ name: "Cash", value: s.cash, color: "#CBD5E1" }] : []),
  ];

  return (
    <>
      <PageHeader title="Your portfolio" subtitle="All your brokers and gold · updated with your latest prices" />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Current value" highlight value={<M>{fmtMoney(s.marketValue, cur)}</M>} sub={<>Cash <M>{fmtMoney(s.cash, cur)}</M></>} />
        <Kpi label="Net deposits" value={<M>{fmtMoney(s.netDeposits, cur)}</M>} sub={<>In <M>{fmtMoney(s.totalDeposits, cur)}</M> · Out <M>{fmtMoney(s.totalWithdrawals, cur)}</M></>} />
        <Kpi
          label="Total return"
          tone={toneClass(s.totalReturn)}
          value={<M>{fmtMoney(s.totalReturn, cur, { sign: true })}</M>}
          sub={
            <>
              <span className={toneClass(s.returnPct)}>{fmtPct(s.returnPct, { sign: true })} on net deposits</span>
              <span className="mt-2 block space-y-0.5 border-t border-line pt-2">
                {[
                  { label: "From sales (realised)", value: s.realized },
                  { label: "On what you hold (unrealised)", value: s.unrealized },
                  ...(Math.abs(other) >= 0.01 ? [{ label: "Before tracking, dividends & fees", value: other }] : []),
                ].map((r) => (
                  <span key={r.label} className="flex justify-between gap-2">
                    <span>{r.label}</span>
                    <M>{fmtMoney(r.value, cur, { sign: true })}</M>
                  </span>
                ))}
              </span>
            </>
          }
        />
        <Kpi
          label="Annualised return (XIRR)"
          tone={toneClass(s.xirr ?? 0)}
          value={fmtPct(s.xirr, { sign: true })}
          sub="Yearly rate that accounts for when you put money in"
        />
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle>Value vs net deposits</CardTitle>
          <ValueChart data={p.history} currency={cur} />
        </Card>
        <Card>
          <CardTitle>Allocation</CardTitle>
          <DonutTabs
            tabs={[
              { key: "broker", label: "Broker", node: <Donut data={byBroker} currency={cur} centerLabel="Total" /> },
              { key: "type", label: "Type", node: <Donut data={byType} currency={cur} centerLabel="Total" /> },
              { key: "asset", label: "Asset", node: <Donut data={byAsset} currency={cur} centerLabel="Total" /> },
              { key: "risk", label: "Risk", node: <Donut data={byRisk} currency={cur} centerLabel="Total" /> },
              ...(strat.stocksValue > 0 ? [{ key: "strategy", label: "Strategy", node: <Donut data={byStrategy} currency={cur} centerLabel="Total" /> }] : []),
            ]}
          />
        </Card>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle>By broker</CardTitle>
          <BrokerBars data={brokers} currency={cur} />
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {brokers.map((b) => (
              <Link key={b.id} href={`/accounts/${b.id}`} className="flex items-center justify-between rounded-xl border border-line p-3 hover:bg-surface">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span className="size-2.5 rounded-full" style={{ background: b.color }} />
                  {b.name}
                </span>
                <span className="text-right text-sm">
                  <M className="block font-semibold">{fmtMoney(b.value, cur)}</M>
                  <span className={`text-xs ${toneClass(b.totalReturn)}`}>{fmtPct(b.returnPct, { sign: true })}</span>
                </span>
              </Link>
            ))}
          </div>
        </Card>
        <Card>
          <CardTitle action={<Link href="/allocation" className="text-xs font-medium text-brand hover:underline">{plan ? "Details" : "Set a target"}</Link>}>
            Target vs actual
          </CardTitle>
          {plan && allocation ? (
            <>
              <p className="mb-4 text-xs text-muted">{plan.name}</p>
              <TargetActualBars data={allocation.buckets.map((b) => ({ name: b.name, target: b.targetPercent, actual: b.actualPercent, color: b.color }))} />
            </>
          ) : (
            <div className="py-6 text-center">
              <p className="text-sm text-muted">Decide how to split your portfolio, e.g. 50 / 30 / 20, and track the drift.</p>
              <LinkButton href="/allocation/new" variant="secondary" className="mt-4">
                Choose a template
              </LinkButton>
            </div>
          )}
        </Card>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <CashWallet rows={brokers.filter((b) => !isOwnBroker(b.broker))} />
        <RiskCard profile={user.riskProfile} overall={mix.overall} shares={{ LOW: mix.share("LOW"), MEDIUM: mix.share("MEDIUM"), HIGH: mix.share("HIGH") }} />
        <StrategyCard groups={strat.groups} stocksValue={strat.stocksValue} portfolioValue={s.marketValue} currency={cur} />
      </section>

      <section className="mt-4">
      <Card>
        <CardTitle action={<Link href="/holdings" className="text-xs font-medium text-brand hover:underline">All holdings</Link>}>Top holdings</CardTitle>
        <ul className="divide-y divide-line">
          {holdings
            .filter((h) => h.quantity > 0)
            .slice(0, 6)
            .map((h) => (
              <li key={h.assetId} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{h.asset.symbol}</p>
                  <p className="truncate text-xs text-muted">
                    {h.asset.name} · {fmtNum(h.quantity)} units
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <M className="block text-sm font-semibold">{fmtMoney(h.marketValue, cur)}</M>
                  <span className={`text-xs ${toneClass(h.unrealized)}`}>
                    <M>{fmtMoney(h.unrealized, cur, { sign: true })}</M> ({fmtPct(h.unrealizedPct, { sign: true })})
                  </span>
                </div>
              </li>
            ))}
        </ul>
      </Card>
      </section>
    </>
  );
}

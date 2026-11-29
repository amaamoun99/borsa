import { notFound } from "next/navigation";
import { Donut, ValueChart } from "@/components/charts";
import { HoldingsList } from "@/components/holdings-list";
import { AccountEditForm } from "@/components/forms/account-edit-form";
import { Kpi } from "@/components/kpi";
import { Card, CardTitle, LinkButton, M, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtMoney, fmtPct, toneClass } from "@/lib/format";
import { OWN_BROKERS, OWN_KIND } from "@/lib/portfolio/savings";
import { loadPortfolio, mergedHoldings } from "@/lib/portfolio/load";

export const dynamic = "force-dynamic";

export default async function AccountDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const p = await loadPortfolio(user.id, { accountId: id });
  const account = p.accounts.find((a) => a.id === id);
  if (!account) notFound();
  const s = p.summary;
  const own = Object.values(OWN_KIND).find((k) => k.broker === account.broker.name);
  const cur = account.currency;
  const holdings = mergedHoldings(p).filter((h) => h.quantity > 0);

  return (
    <>
      <PageHeader
        title={account.nickname}
        subtitle={`${account.broker.name} · ${p.txs.length} transactions`}
        action={own ? <LinkButton href={own.page}>Add or sell</LinkButton> : <LinkButton href={`/transactions/new?account=${id}`}>Add transaction</LinkButton>}
      />
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Current value" highlight value={<M>{fmtMoney(s.marketValue, cur)}</M>} />
        <Kpi label="Net deposits" value={<M>{fmtMoney(s.netDeposits, cur)}</M>} />
        <Kpi label="Total return" tone={toneClass(s.totalReturn)} value={<M>{fmtMoney(s.totalReturn, cur, { sign: true })}</M>} sub={fmtPct(s.returnPct, { sign: true })} />
        <Kpi label="XIRR" tone={toneClass(s.xirr ?? 0)} value={fmtPct(s.xirr, { sign: true })} sub={<>Cash <M>{fmtMoney(s.cash, cur)}</M></>} />
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle>Value vs net deposits</CardTitle>
          {p.history.length > 0 ? <ValueChart data={p.history} currency={cur} /> : <p className="text-sm text-muted">No transactions yet.</p>}
        </Card>
        <Card>
          <CardTitle>Split</CardTitle>
          <Donut
            data={[...holdings.map((h) => ({ name: h.asset.symbol, value: h.marketValue })), ...(s.cash > 0 ? [{ name: "Cash", value: s.cash, color: "#CBD5E1" }] : [])]}
            currency={cur}
            centerLabel="Total"
          />
        </Card>
      </section>

      {holdings.length > 0 && (
        <Card className="mt-4 p-0 sm:p-0">
          <div className="p-4 pb-0 sm:p-5 sm:pb-0">
            <CardTitle>Holdings</CardTitle>
          </div>
          <HoldingsList
            currency={cur}
            rows={holdings.map((h) => ({
              id: h.assetId,
              symbol: h.asset.symbol,
              name: h.asset.name,
              type: h.asset.type,
              risk: h.asset.riskLevel,
              strategy: h.strategy,
              quantity: h.quantity,
              avgCost: h.avgCost,
              price: h.price,
              priceDate: h.priceDate?.toISOString() ?? null,
              value: h.marketValue,
              unrealized: h.unrealized,
              unrealizedPct: h.unrealizedPct,
              realized: h.realized,
              weight: h.weight,
              brokers: [account.nickname],
            }))}
          />
        </Card>
      )}

      {!own && (
      <Card className="mt-4">
        <CardTitle>Account settings</CardTitle>
        <AccountEditForm
          account={{ id: account.id, nickname: account.nickname, brokerId: account.brokerId, currency: account.currency }}
          brokers={(await db.broker.findMany({ where: { name: { notIn: OWN_BROKERS } }, orderBy: { name: "asc" } })).map((b) => ({ id: b.id, name: b.name }))}
          txCount={p.txs.length}
        />
      </Card>
      )}
    </>
  );
}

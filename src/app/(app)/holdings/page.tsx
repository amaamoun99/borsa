import { Card, EmptyState, LinkButton, M, PageHeader } from "@/components/ui";
import { HoldingsList } from "@/components/holdings-list";
import { requireUser } from "@/lib/auth";
import { fmtMoney } from "@/lib/format";
import { loadPortfolio, mergedHoldings } from "@/lib/portfolio/load";

export const dynamic = "force-dynamic";

export default async function HoldingsPage() {
  const user = await requireUser();
  const p = await loadPortfolio(user.id);
  const rows = mergedHoldings(p).filter((h) => h.quantity > 0);
  const accountName = new Map(p.accounts.map((a) => [a.id, a.nickname]));
  return (
    <>
      <PageHeader
        title="Holdings"
        subtitle={
          <>
            Same asset across brokers is merged · Holdings <M>{fmtMoney(p.summary.holdingsValue, user.baseCurrency)}</M> · Cash{" "}
            <M>{fmtMoney(p.summary.cash, user.baseCurrency)}</M>
          </>
        }
        action={<LinkButton href="/prices" variant="secondary">Update prices</LinkButton>}
      />
      {rows.length === 0 ? (
        <EmptyState title="No open positions" body="Add a buy transaction to see it here." action={<LinkButton href="/transactions/new">Add transaction</LinkButton>} />
      ) : (
        <Card className="p-0 sm:p-0">
          <HoldingsList
            currency={user.baseCurrency}
            rows={rows.map((h) => ({
              id: h.assetId,
              symbol: h.asset.symbol,
              name: h.asset.name,
              type: h.asset.type,
              risk: h.asset.riskLevel,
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

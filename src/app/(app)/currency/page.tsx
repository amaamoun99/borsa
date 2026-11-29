import Link from "next/link";
import { CurrencyForm } from "@/components/forms/currency-form";
import { PriceForm } from "@/components/forms/price-form";
import { Kpi } from "@/components/kpi";
import { Card, CardTitle, M, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { cn, fmtDate, fmtMoney, fmtNum, fmtPct, toneClass } from "@/lib/format";
import { loadPortfolio } from "@/lib/portfolio/load";
import { CURRENCY_BROKER } from "@/lib/portfolio/savings";

export const dynamic = "force-dynamic";

export default async function CurrencyPage() {
  const user = await requireUser();
  const cur = user.baseCurrency;
  const p = await loadPortfolio(user.id);
  const own = new Set(p.accounts.filter((a) => a.broker.name === CURRENCY_BROKER).map((a) => a.id));
  const holdings = p.summary.holdings.filter((h) => own.has(h.accountId) && h.quantity > 0).map((h) => ({ ...h, asset: p.assets.get(h.assetId)! }));
  const value = holdings.reduce((s, h) => s + h.marketValue, 0);
  const cost = holdings.reduce((s, h) => s + h.costBasis, 0);
  const history = p.txs.filter((t) => own.has(t.accountId) && (t.type === "BUY" || t.type === "SELL")).reverse();
  const priceRows = holdings.map((h) => {
    const last = p.book.latest(h.assetId);
    return { id: h.assetId, symbol: h.asset.symbol, name: h.asset.name, type: h.asset.type, last: last?.price ?? null, lastDate: last?.date.toISOString() ?? null };
  });
  const th = "py-2 text-right font-medium";
  const td = "py-2.5 text-right tabular-nums";

  return (
    <>
      <PageHeader title="Currency savings" subtitle="Dollars and other foreign currency you keep yourself." />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label="Value today" highlight value={<M>{fmtMoney(value, cur)}</M>} />
        <Kpi label="Total paid" value={<M>{fmtMoney(cost, cur)}</M>} />
        <Kpi
          label="Profit"
          tone={toneClass(value - cost)}
          value={<M>{fmtMoney(value - cost, cur, { sign: true })}</M>}
          sub={cost > 0 ? fmtPct((value - cost) / cost, { sign: true }) : undefined}
        />
      </section>

      <Card className="mt-4">
        <CardTitle>What you hold</CardTitle>
        {holdings.length === 0 ? (
          <p className="text-sm text-muted">Nothing yet. Add what you own below, with the rate you bought it at.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 text-left font-medium">Currency</th>
                  <th className={th}>Amount</th>
                  <th className={th}>Rate paid</th>
                  <th className={th}>Rate today</th>
                  <th className={th}>Value</th>
                  <th className={th}>Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {holdings.map((h) => (
                  <tr key={h.assetId + h.accountId}>
                    <td className="py-2.5 font-medium">{h.asset.symbol}</td>
                    <td className={td}><M>{fmtNum(h.quantity, 2)}</M></td>
                    <td className={td}>{fmtNum(h.avgCost, 4)}</td>
                    <td className={td}>{h.price != null ? fmtNum(h.price, 4) : "—"}</td>
                    <td className={cn(td, "font-semibold")}><M>{fmtMoney(h.marketValue, cur)}</M></td>
                    <td className={cn(td, toneClass(h.unrealized))}>
                      <M className="block">{fmtMoney(h.unrealized, cur, { sign: true })}</M>
                      <span className="text-xs">{fmtPct(h.unrealizedPct, { sign: true })}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Add currency</CardTitle>
          <CurrencyForm mode="buy" currency={cur} />
        </Card>
        <div className="space-y-4">
          {priceRows.length > 0 && (
            <Card>
              <CardTitle>Today’s rates</CardTitle>
              <PriceForm rows={priceRows} />
            </Card>
          )}
          {holdings.length > 0 && (
            <Card>
              <CardTitle>Sell / exchange back</CardTitle>
              <CurrencyForm mode="sell" currency={cur} />
            </Card>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <Card className="mt-4">
          <CardTitle>Purchases and sales</CardTitle>
          <ul className="divide-y divide-line">
            {history.map((t) => (
              <li key={t.id}>
                <Link href={`/transactions/${t.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:bg-surface">
                  <span>
                    {t.type === "BUY" ? "Bought" : "Sold"} {fmtNum(t.quantity ?? 0, 2)} {p.assets.get(t.assetId!)?.symbol} at {fmtNum(t.price ?? 0, 4)}
                    <span className="ml-2 text-xs text-muted">{fmtDate(t.date)}</span>
                  </span>
                  <M className="font-medium">{fmtMoney(t.type === "BUY" ? t.amount + t.fees : t.amount - t.fees, cur)}</M>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="mt-4 text-xs text-muted">Rates are entered by hand, as {cur} for one unit.</p>
    </>
  );
}

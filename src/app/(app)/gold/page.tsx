import Link from "next/link";
import { GoldForm } from "@/components/forms/gold-form";
import { PriceForm } from "@/components/forms/price-form";
import { Kpi } from "@/components/kpi";
import { Card, CardTitle, LinkButton, M, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { cn, fmtDate, fmtMoney, fmtNum, fmtPct, toneClass } from "@/lib/format";
import { GOLD_KARATS, goldCostSplit, PHYSICAL_GOLD_BROKER } from "@/lib/portfolio/gold";
import { loadPortfolio } from "@/lib/portfolio/load";

export const dynamic = "force-dynamic";

export default async function GoldPage() {
  const user = await requireUser();
  const cur = user.baseCurrency;
  const p = await loadPortfolio(user.id);
  const accounts = new Map(p.accounts.map((a) => [a.id, a]));
  const isPhysical = (accountId: string) => accounts.get(accountId)?.broker.name === PHYSICAL_GOLD_BROKER;
  const karat = (symbol: string) => GOLD_KARATS.find((k) => k.symbol === symbol)?.label ?? symbol;

  const gold = p.summary.holdings.filter((h) => h.quantity > 0 && (isPhysical(h.accountId) || p.assets.get(h.assetId)?.type === "GOLD"));
  const physical = gold
    .filter((h) => isPhysical(h.accountId))
    .map((h) => ({
      ...h,
      asset: p.assets.get(h.assetId)!,
      ...goldCostSplit(
        p.txs.filter((t) => t.accountId === h.accountId),
        h.assetId,
        h.quantity,
        h.costBasis,
      ),
    }));
  const virtual = gold.filter((h) => !isPhysical(h.accountId)).map((h) => ({ ...h, asset: p.assets.get(h.assetId)! }));

  const value = gold.reduce((s, h) => s + h.marketValue, 0);
  const cost = gold.reduce((s, h) => s + h.costBasis, 0);
  const making = physical.reduce((s, h) => s + h.making, 0);
  const history = p.txs.filter((t) => isPhysical(t.accountId) && (t.type === "BUY" || t.type === "SELL")).reverse();
  const priceRows = [...new Map(gold.map((h) => [h.assetId, p.assets.get(h.assetId)!])).values()].map((a) => {
    const last = p.book.latest(a.id);
    return { id: a.id, symbol: a.symbol, name: a.name, type: a.type, last: last?.price ?? null, lastDate: last?.date.toISOString() ?? null };
  });

  const profit = (v: number, c: number) => (
    <span className={toneClass(v - c)}>
      <M className="block">{fmtMoney(v - c, cur, { sign: true })}</M>
      <span className="text-xs">{c > 0 ? fmtPct((v - c) / c, { sign: true }) : "—"}</span>
    </span>
  );
  const th = "py-2 text-right font-medium";
  const td = "py-2.5 text-right tabular-nums";

  return (
    <>
      <PageHeader title="Gold" subtitle="Gold you keep yourself, and gold funds held at your brokers." />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Gold value today" highlight value={<M>{fmtMoney(value, cur)}</M>} />
        <Kpi label="Total paid" value={<M>{fmtMoney(cost, cur)}</M>} sub={<>Masna3ia <M>{fmtMoney(making, cur)}</M></>} />
        <Kpi
          label="Profit"
          tone={toneClass(value - cost)}
          value={<M>{fmtMoney(value - cost, cur, { sign: true })}</M>}
          sub={cost > 0 ? fmtPct((value - cost) / cost, { sign: true }) : undefined}
        />
        <Kpi label="Physical grams" value={fmtNum(physical.reduce((s, h) => s + h.quantity, 0), 3)} />
      </section>

      <Card className="mt-4">
        <CardTitle>Physical gold</CardTitle>
        {physical.length === 0 ? (
          <p className="text-sm text-muted">Nothing yet. Add what you own below, with the date and price you bought it at.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 text-left font-medium">Karat</th>
                  <th className={th}>Grams</th>
                  <th className={th}>Paid / g</th>
                  <th className={th}>Masna3ia / g</th>
                  <th className={th}>Today / g</th>
                  <th className={th}>Value</th>
                  <th className={th}>Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {physical.map((h) => (
                  <tr key={h.assetId + h.accountId}>
                    <td className="py-2.5 font-medium">{karat(h.asset.symbol)}</td>
                    <td className={td}>{fmtNum(h.quantity, 3)}</td>
                    <td className={td}><M>{fmtNum(h.paidPerGram, 2)}</M></td>
                    <td className={td}><M>{fmtNum(h.makingPerGram, 2)}</M></td>
                    <td className={td}>{h.price != null ? fmtNum(h.price, 2) : "—"}</td>
                    <td className={cn(td, "font-semibold")}><M>{fmtMoney(h.marketValue, cur)}</M></td>
                    <td className={td}>{profit(h.marketValue, h.costBasis)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Add physical gold</CardTitle>
          <GoldForm mode="buy" currency={cur} />
        </Card>
        <div className="space-y-4">
          {priceRows.length > 0 && (
            <Card>
              <CardTitle>Today’s prices</CardTitle>
              <PriceForm rows={priceRows} />
            </Card>
          )}
          {physical.length > 0 && (
            <Card>
              <CardTitle>Sell physical gold</CardTitle>
              <GoldForm mode="sell" currency={cur} />
            </Card>
          )}
        </div>
      </div>

      <Card className="mt-4">
        <CardTitle action={<LinkButton href="/transactions/new?type=BUY" variant="secondary">Buy at a broker</LinkButton>}>Virtual gold (at brokers)</CardTitle>
        {virtual.length === 0 ? (
          <p className="text-sm text-muted">No gold funds at your brokers.</p>
        ) : (
          <ul className="divide-y divide-line">
            {virtual.map((h) => (
              <li key={h.assetId + h.accountId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{h.asset.symbol}</p>
                  <p className="text-xs text-muted">
                    {accounts.get(h.accountId)?.nickname} · {fmtNum(h.quantity)} units
                  </p>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <M className="font-semibold">{fmtMoney(h.marketValue, cur)}</M>
                  {profit(h.marketValue, h.costBasis)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {history.length > 0 && (
        <Card className="mt-4">
          <CardTitle>Physical purchases and sales</CardTitle>
          <ul className="divide-y divide-line">
            {history.map((t) => (
              <li key={t.id}>
                <Link href={`/transactions/${t.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:bg-surface">
                  <span>
                    {t.type === "BUY" ? "Bought" : "Sold"} {fmtNum(t.quantity ?? 0, 3)} g · {karat(p.assets.get(t.assetId!)?.symbol ?? "")}
                    <span className="ml-2 text-xs text-muted">{fmtDate(t.date)}</span>
                  </span>
                  <M className="font-medium">{fmtMoney(t.type === "BUY" ? t.amount + t.fees : t.amount - t.fees, cur)}</M>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="mt-4 text-xs text-muted">Masna3ia counts as money you paid, not as value, so a new purchase starts slightly below zero.</p>
    </>
  );
}

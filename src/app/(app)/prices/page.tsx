import { deletePrice } from "@/app/actions/data";
import { PriceForm } from "@/components/forms/price-form";
import { Card, CardTitle, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtNum } from "@/lib/format";
import { loadPortfolio } from "@/lib/portfolio/load";

export const dynamic = "force-dynamic";

export default async function PricesPage() {
  const user = await requireUser();
  const p = await loadPortfolio(user.id);
  const heldIds = new Set(p.summary.holdings.filter((h) => h.quantity > 0).map((h) => h.assetId));
  const assets = await db.asset.findMany({ where: { id: { in: [...heldIds] } }, orderBy: { symbol: "asc" } });
  const recent = await db.price.findMany({
    where: { assetId: { in: [...heldIds] } },
    include: { asset: true },
    orderBy: [{ date: "desc" }],
    take: 40,
  });

  return (
    <>
      <PageHeader
        title="Prices"
        subtitle="Update the latest price for stocks and NAV for funds. Live EGX quotes will plug in here in a later release."
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardTitle>Update prices</CardTitle>
          {assets.length === 0 ? (
            <p className="text-sm text-muted">Prices appear here for assets you currently hold.</p>
          ) : (
            <PriceForm
              rows={assets.map((a) => {
                const last = p.book.latest(a.id);
                return { id: a.id, symbol: a.symbol, name: a.name, type: a.type, last: last?.price ?? null, lastDate: last?.date.toISOString() ?? null };
              })}
            />
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle>Recent entries</CardTitle>
          {recent.length === 0 ? (
            <p className="text-sm text-muted">No manual prices yet. Until you add one, holdings are valued at the last trade price.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <span className="font-medium">{r.asset.symbol}</span>
                    <span className="ml-2 text-xs text-muted">{fmtDate(r.date)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">{fmtNum(Number(r.price), 4)}</span>
                    <form action={deletePrice}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-down" title="Delete price">
                        ×
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

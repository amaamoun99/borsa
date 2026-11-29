import Link from "next/link";
import { redirect } from "next/navigation";
import { activatePlan, deletePlan, deleteTemplate } from "@/app/actions/data";
import { DepositCalculator, RebalanceTable } from "@/components/allocation/calculators";
import { Donut, TargetActualBars } from "@/components/charts";
import { Button, Card, CardTitle, LinkButton, M, PageHeader, Select } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { cn, fmtMoney, fmtPct, toneClass } from "@/lib/format";
import { loadPortfolio } from "@/lib/portfolio/load";
import { bucketFor } from "@/lib/portfolio/allocation";
import { allocationFor, loadActivePlan, toBucketDefs, valuedItems } from "@/lib/portfolio/plan";

export const dynamic = "force-dynamic";

export default async function AllocationPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const { account } = await searchParams;
  const user = await requireUser();
  const cur = user.baseCurrency;
  const [plan, plans, p, myTemplates] = await Promise.all([
    loadActivePlan(user.id),
    db.allocationPlan.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } }),
    loadPortfolio(user.id),
    db.allocationTemplate.findMany({ where: { ownerId: user.id } }),
  ]);
  if (!plan) redirect("/allocation/new");

  const state = allocationFor(p, plan, account || undefined);
  const threshold = Number(plan.driftThreshold);
  // Holdings no bucket picks up are listed, so nothing you own silently disappears from this page.
  const defs = toBucketDefs(plan);
  const unassigned = valuedItems(p, account || undefined).filter((i) => i.assetId !== null && !bucketFor(i, defs));
  const unassignedSymbols = [...new Set(unassigned.map((i) => p.assets.get(i.assetId!)?.symbol))].join(", ");
  const offTrack = state.buckets.filter((b) => Math.abs(b.drift) > threshold);
  // When the plan splits stocks by strategy, flag stocks that haven't been marked yet.
  const usesStrategies = plan.buckets.some((b) => b.strategies.length > 0);
  const unmarked = usesStrategies
    ? p.summary.holdings.filter((h) => h.quantity > 0 && p.assets.get(h.assetId)?.type === "STOCK" && !p.strategies.has(h.assetId) && (!account || h.accountId === account))
    : [];
  const unmarkedSymbols = [...new Set(unmarked.map((h) => p.assets.get(h.assetId)!.symbol))];

  return (
    <>
      <PageHeader
        title="Allocation"
        subtitle={`${plan.name} · alert when a bucket drifts more than ±${threshold} pts`}
        action={
          <div className="flex gap-2">
            <LinkButton href={`/allocation/${plan.id}/edit`} variant="secondary">
              Edit plan
            </LinkButton>
            <LinkButton href="/allocation/new">New plan</LinkButton>
          </div>
        }
      />

      <form className="mb-4 flex flex-wrap gap-2">
        <Select name="account" defaultValue={account ?? ""} className="w-full sm:w-64">
          <option value="">All brokers combined</option>
          {p.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nickname}
            </option>
          ))}
        </Select>
        <button className="min-h-11 rounded-xl border border-line px-4 text-sm font-medium hover:bg-surface">Apply</button>
      </form>

      {state.total === 0 ? (
        <Card className="text-sm text-muted">Nothing to allocate yet. Add deposits and buys first.</Card>
      ) : (
        <>
          <div
            className={cn(
              "mb-4 rounded-2xl border px-4 py-3 text-sm",
              offTrack.length ? "border-amber-200 bg-amber-50 text-amber-800" : "border-brand/30 bg-brand-soft/50 text-brand-dark",
            )}
          >
            {offTrack.length
              ? `${offTrack.map((b) => `${b.name} (${b.drift > 0 ? "+" : ""}${b.drift.toFixed(1)} pts)`).join(", ")} ${offTrack.length > 1 ? "are" : "is"} outside your ±${threshold} pt range.`
              : "You’re on track: every bucket is within your drift range."}
            {unmarkedSymbols.length > 0 && (
              <span className="mt-1 block text-xs">
                {unmarkedSymbols.join(", ")} {unmarkedSymbols.length > 1 ? "aren’t" : "isn’t"} marked fundamental or technical yet, so{" "}
                {unmarkedSymbols.length > 1 ? "they count" : "it counts"} under the plain “Stock” bucket.{" "}
                <Link href="/holdings?strategy=NONE" className="font-medium underline">
                  Mark them
                </Link>
              </span>
            )}
            {state.unassignedValue > 0 && (
              <span className="mt-1 block text-xs">
                <M>{fmtMoney(state.unassignedValue, cur)}</M> isn’t in any bucket. Edit the plan to cover every asset type.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardTitle>Target vs actual</CardTitle>
              <TargetActualBars data={state.buckets.map((b) => ({ name: b.name, target: b.targetPercent, actual: b.actualPercent, color: b.color }))} />
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="py-2 font-medium">Bucket</th>
                      <th className="py-2 text-right font-medium">Value</th>
                      <th className="py-2 text-right font-medium">Profit</th>
                      <th className="py-2 text-right font-medium">Target value</th>
                      <th className="py-2 text-right font-medium">Difference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {state.buckets.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 font-medium">{b.name}</td>
                        <td className="py-2.5 text-right tabular-nums"><M>{fmtMoney(b.value, cur)}</M></td>
                        <td className={cn("py-2.5 text-right tabular-nums", b.profitPct === null ? "text-muted" : toneClass(b.profit))}>
                          {b.profitPct === null ? (
                            "—"
                          ) : (
                            <>
                              <M>{fmtMoney(b.profit, cur, { sign: true })}</M>
                              <span className="block text-xs">{fmtPct(b.profitPct, { sign: true })}</span>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 text-right tabular-nums"><M>{fmtMoney(b.targetValue, cur)}</M></td>
                        <td className={cn("py-2.5 text-right tabular-nums", Math.abs(b.drift) > threshold ? "font-semibold text-amber-600" : "text-muted")}>
                          <M>{fmtMoney(b.driftValue, cur, { sign: true })}</M>
                        </td>
                      </tr>
                    ))}
                    {state.unassignedValue > 0 && (
                      <tr className="bg-amber-50">
                        <td className="py-2.5 font-medium">
                          Not in any bucket
                          <span className="block text-xs font-normal text-amber-800">
                            {unassignedSymbols} ·{" "}
                            <Link href={`/allocation/${plan.id}/edit`} className="underline">
                              Add to a bucket
                            </Link>
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums"><M>{fmtMoney(state.unassignedValue, cur)}</M></td>
                        <td className="py-2.5 text-right text-muted">—</td>
                        <td className="py-2.5 text-right text-muted">—</td>
                        <td className="py-2.5 text-right text-muted">—</td>
                      </tr>
                    )}
                    {state.cash > 0 && (
                      <tr>
                        <td className="py-2.5 font-medium">
                          Cash <span className="block text-xs font-normal text-muted">Not invested yet</span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums"><M>{fmtMoney(state.cash, cur)}</M></td>
                        <td className="py-2.5 text-right text-muted">—</td>
                        <td className="py-2.5 text-right text-muted">—</td>
                        <td className="py-2.5 text-right text-muted">—</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card>
              <CardTitle>Actual split</CardTitle>
              <Donut
                data={[
                  ...state.buckets.map((b) => ({ name: b.name, value: b.value, color: b.color })),
                  ...(state.cash > 0 ? [{ name: "Cash", value: state.cash, color: "#CBD5E1" }] : []),
                ]}
                currency={cur}
                centerLabel="Total"
              />
              <p className="mt-6 mb-3 text-xs font-medium text-muted">Target</p>
              <div className="flex h-3 overflow-hidden rounded-full">
                {state.buckets.map((b) => (
                  <div key={b.id} style={{ width: `${b.targetPercent}%`, background: b.color }} title={`${b.name} ${b.targetPercent}%`} />
                ))}
              </div>
            </Card>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DepositCalculator state={state} currency={cur} />
            <RebalanceTable state={state} currency={cur} />
          </div>
        </>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Your plans</CardTitle>
          <ul className="divide-y divide-line">
            {plans.map((pl) => (
              <li key={pl.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-sm font-medium">
                  {pl.name}
                  {pl.active && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand-dark">Active</span>}
                </span>
                <div className="flex gap-1">
                  {!pl.active && (
                    <form action={activatePlan}>
                      <input type="hidden" name="id" value={pl.id} />
                      <Button variant="ghost" className="min-h-9 px-3 text-xs">Use</Button>
                    </form>
                  )}
                  <form action={deletePlan}>
                    <input type="hidden" name="id" value={pl.id} />
                    <Button variant="ghost" className="min-h-9 px-3 text-xs text-down">Delete</Button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle action={<Link href="/allocation/new" className="text-xs font-medium text-brand hover:underline">Browse templates</Link>}>My templates</CardTitle>
          {myTemplates.length === 0 ? (
            <p className="text-sm text-muted">Tick “Also save as my template” when creating a plan to reuse it later.</p>
          ) : (
            <ul className="divide-y divide-line">
              {myTemplates.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                  {t.name}
                  <form action={deleteTemplate}>
                    <input type="hidden" name="id" value={t.id} />
                    <Button variant="ghost" className="min-h-9 px-3 text-xs text-down">Delete</Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <p className="mt-6 text-xs text-muted">Borsa only calculates against the targets you set. It isn’t investment advice.</p>
    </>
  );
}

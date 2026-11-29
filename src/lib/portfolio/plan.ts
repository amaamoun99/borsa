import "server-only";
import { db } from "@/lib/db";
import { computeAllocation, type BucketDef, type ValuedItem } from "./allocation";
import type { Portfolio } from "./load";

export async function loadActivePlan(userId: string, planId?: string) {
  return db.allocationPlan.findFirst({
    where: planId ? { id: planId, userId } : { userId, active: true },
    include: { buckets: { orderBy: { sortOrder: "asc" }, include: { assignments: true } } },
  });
}

export type PlanWithBuckets = NonNullable<Awaited<ReturnType<typeof loadActivePlan>>>;

export function toBucketDefs(plan: PlanWithBuckets): BucketDef[] {
  return plan.buckets.map((b) => ({
    id: b.id,
    name: b.name,
    targetPercent: Number(b.targetPercent),
    color: b.color,
    assetTypes: b.assetTypes,
    strategies: b.strategies,
    assetIds: b.assignments.map((a) => a.assetId),
  }));
}

/** Holdings + broker wallet cash (treated as cash-like) valued for allocation. */
export function valuedItems(p: Portfolio, accountId?: string): ValuedItem[] {
  const items: ValuedItem[] = [];
  for (const h of p.summary.holdings) {
    if (accountId && h.accountId !== accountId) continue;
    if (h.marketValue <= 0) continue;
    const a = p.assets.get(h.assetId);
    items.push({ assetId: h.assetId, type: a?.type ?? "STOCK", strategy: p.strategies.get(h.assetId) ?? null, value: h.marketValue, cost: h.costBasis });
  }
  for (const [acc, cash] of p.summary.cashByAccount) {
    if (accountId && acc !== accountId) continue;
    if (cash > 0) items.push({ assetId: null, type: "CASH_LIKE", value: cash });
  }
  return items;
}

export function allocationFor(p: Portfolio, plan: PlanWithBuckets, accountId?: string) {
  return computeAllocation(valuedItems(p, accountId), toBucketDefs(plan));
}

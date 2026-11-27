import type { AssetType } from "./types";

export interface BucketDef {
  id: string;
  name: string;
  targetPercent: number; // 0..100
  color: string;
  assetTypes: AssetType[];
  assetIds: string[]; // explicit assignments override asset types
}

export interface ValuedItem {
  assetId: string | null; // null = broker cash
  type: AssetType;
  value: number;
}

export interface BucketState extends BucketDef {
  value: number;
  actualPercent: number;
  drift: number; // percentage points, actual − target
  driftValue: number; // EGP, actual − target value
  targetValue: number;
}

export interface AllocationState {
  buckets: BucketState[];
  unassignedValue: number;
  total: number; // value covered by buckets (unassigned excluded)
  targetSum: number;
}

export function bucketFor(item: ValuedItem, buckets: BucketDef[]): BucketDef | null {
  if (item.assetId) {
    const explicit = buckets.find((b) => b.assetIds.includes(item.assetId!));
    if (explicit) return explicit;
  }
  return buckets.find((b) => b.assetTypes.includes(item.type)) ?? null;
}

export function computeAllocation(items: ValuedItem[], buckets: BucketDef[]): AllocationState {
  const values = new Map<string, number>(buckets.map((b) => [b.id, 0]));
  let unassignedValue = 0;
  for (const it of items) {
    if (it.value <= 0) continue;
    const b = bucketFor(it, buckets);
    if (b) values.set(b.id, (values.get(b.id) ?? 0) + it.value);
    else unassignedValue += it.value;
  }
  const total = [...values.values()].reduce((a, b) => a + b, 0);
  const targetSum = buckets.reduce((a, b) => a + b.targetPercent, 0);
  return {
    total,
    unassignedValue,
    targetSum,
    buckets: buckets.map((b) => {
      const value = values.get(b.id) ?? 0;
      const actualPercent = total > 0 ? (value / total) * 100 : 0;
      const targetValue = (b.targetPercent / 100) * total;
      return { ...b, value, actualPercent, drift: actualPercent - b.targetPercent, driftValue: value - targetValue, targetValue };
    }),
  };
}

/**
 * Split new money across buckets so the portfolio moves toward target without selling.
 * Underweight buckets are filled first (proportionally to their gap); any money left after
 * every bucket reaches target is split by target weights.
 */
export function splitDeposit(state: AllocationState, deposit: number): { bucketId: string; amount: number }[] {
  if (deposit <= 0 || state.buckets.length === 0) return state.buckets.map((b) => ({ bucketId: b.id, amount: 0 }));
  const targetSum = state.targetSum || 100;
  const newTotal = state.total + deposit;
  const needs = state.buckets.map((b) => Math.max(0, (b.targetPercent / targetSum) * newTotal - b.value));
  const totalNeed = needs.reduce((a, b) => a + b, 0);
  let amounts: number[];
  if (totalNeed >= deposit && totalNeed > 0) {
    amounts = needs.map((n) => (n / totalNeed) * deposit);
  } else {
    const rest = deposit - totalNeed;
    amounts = state.buckets.map((b, i) => needs[i] + (b.targetPercent / targetSum) * rest);
  }
  return state.buckets.map((b, i) => ({ bucketId: b.id, amount: amounts[i] }));
}

/** Buy (+) / sell (−) per bucket to land exactly on target with the current total. */
export function rebalanceDeltas(state: AllocationState): { bucketId: string; delta: number }[] {
  const targetSum = state.targetSum || 100;
  return state.buckets.map((b) => ({ bucketId: b.id, delta: (b.targetPercent / targetSum) * state.total - b.value }));
}

export interface TemplateBucket {
  name: string;
  targetPercent: number;
  color: string;
  assetTypes: AssetType[];
}

export const SYSTEM_TEMPLATES: { name: string; description: string; buckets: TemplateBucket[] }[] = [
  {
    name: "50 / 30 / 20",
    description: "Half in stocks, a third in equity funds, the rest in safe assets.",
    buckets: [
      { name: "Stocks", targetPercent: 50, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Equity funds", targetPercent: 30, color: "#0EA5E9", assetTypes: ["FUND"] },
      { name: "Money market & gold", targetPercent: 20, color: "#F59E0B", assetTypes: ["CASH_LIKE", "GOLD"] },
    ],
  },
  {
    name: "Classic 60 / 40",
    description: "The traditional growth vs. stability split.",
    buckets: [
      { name: "Equities", targetPercent: 60, color: "#16A34A", assetTypes: ["STOCK", "FUND"] },
      { name: "Fixed income & money market", targetPercent: 40, color: "#6366F1", assetTypes: ["CASH_LIKE", "GOLD"] },
    ],
  },
  {
    name: "Conservative 20 / 30 / 50",
    description: "Capital preservation first, some growth on top.",
    buckets: [
      { name: "Stocks", targetPercent: 20, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Funds", targetPercent: 30, color: "#0EA5E9", assetTypes: ["FUND"] },
      { name: "Money market & fixed income", targetPercent: 50, color: "#6366F1", assetTypes: ["CASH_LIKE"] },
    ],
  },
  {
    name: "Balanced 40 / 30 / 20 / 10",
    description: "Diversified across stocks, funds, cash and gold.",
    buckets: [
      { name: "Stocks", targetPercent: 40, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Equity funds", targetPercent: 30, color: "#0EA5E9", assetTypes: ["FUND"] },
      { name: "Money market", targetPercent: 20, color: "#6366F1", assetTypes: ["CASH_LIKE"] },
      { name: "Gold", targetPercent: 10, color: "#F59E0B", assetTypes: ["GOLD"] },
    ],
  },
  {
    name: "Growth 80 / 15 / 5",
    description: "Mostly equities with a small cash buffer.",
    buckets: [
      { name: "Stocks", targetPercent: 80, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Funds", targetPercent: 15, color: "#0EA5E9", assetTypes: ["FUND", "GOLD"] },
      { name: "Cash-like", targetPercent: 5, color: "#94A3B8", assetTypes: ["CASH_LIKE"] },
    ],
  },
  {
    name: "Equal weight",
    description: "Same share for each asset class.",
    buckets: [
      { name: "Stocks", targetPercent: 25, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Funds", targetPercent: 25, color: "#0EA5E9", assetTypes: ["FUND"] },
      { name: "Gold", targetPercent: 25, color: "#F59E0B", assetTypes: ["GOLD"] },
      { name: "Cash-like", targetPercent: 25, color: "#6366F1", assetTypes: ["CASH_LIKE"] },
    ],
  },
];

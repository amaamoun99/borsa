import type { AssetType, RiskLevel, Strategy } from "./types";

export interface BucketDef {
  id: string;
  name: string;
  targetPercent: number; // 0..100
  color: string;
  assetTypes: AssetType[];
  strategies?: Strategy[]; // stocks marked with these strategies land here
  assetIds: string[]; // explicit assignments override everything
}

export interface ValuedItem {
  assetId: string | null; // null = broker cash
  cost?: number; // cost basis of a holding, for profit per bucket
  type: AssetType;
  strategy?: Strategy | null;
  value: number;
}

export interface BucketState extends BucketDef {
  value: number;
  actualPercent: number;
  drift: number; // percentage points, actual − target
  driftValue: number; // EGP, actual − target value
  targetValue: number;
  profit: number; // unrealised, value − cost
  profitPct: number | null; // null when the bucket holds nothing with a cost
}

export interface AllocationState {
  buckets: BucketState[];
  unassignedValue: number;
  total: number; // buckets + broker cash (unassigned excluded)
  cash: number; // uninvested broker cash: part of the total, but in no bucket
  targetSum: number;
}

export function bucketFor(item: ValuedItem, buckets: BucketDef[]): BucketDef | null {
  if (item.assetId) {
    const explicit = buckets.find((b) => b.assetIds.includes(item.assetId!));
    if (explicit) return explicit;
  }
  if (item.strategy) {
    const byStrategy = buckets.find((b) => b.strategies?.includes(item.strategy!));
    if (byStrategy) return byStrategy;
  }
  return buckets.find((b) => b.assetTypes.includes(item.type)) ?? null;
}

export function computeAllocation(items: ValuedItem[], buckets: BucketDef[]): AllocationState {
  const values = new Map<string, number>(buckets.map((b) => [b.id, 0]));
  const costs = new Map<string, number>();
  const gains = new Map<string, number>();
  let unassignedValue = 0;
  let cash = 0;
  for (const it of items) {
    if (it.value <= 0) continue;
    // Cash waiting in a broker isn't invested, so it never counts as a fixed income or money market fund.
    if (it.assetId === null) {
      cash += it.value;
      continue;
    }
    const b = bucketFor(it, buckets);
    if (!b) {
      unassignedValue += it.value;
      continue;
    }
    values.set(b.id, (values.get(b.id) ?? 0) + it.value);
    if (it.cost !== undefined) {
      costs.set(b.id, (costs.get(b.id) ?? 0) + it.cost);
      gains.set(b.id, (gains.get(b.id) ?? 0) + it.value - it.cost);
    }
  }
  const total = [...values.values()].reduce((a, b) => a + b, cash);
  const targetSum = buckets.reduce((a, b) => a + b.targetPercent, 0);
  return {
    total,
    cash,
    unassignedValue,
    targetSum,
    buckets: buckets.map((b) => {
      const value = values.get(b.id) ?? 0;
      const actualPercent = total > 0 ? (value / total) * 100 : 0;
      const targetValue = (b.targetPercent / 100) * total;
      const profit = gains.get(b.id) ?? 0;
      const cost = costs.get(b.id) ?? 0;
      return { ...b, value, actualPercent, drift: actualPercent - b.targetPercent, driftValue: value - targetValue, targetValue, profit, profitPct: cost > 0 ? profit / cost : null };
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
  strategies?: Strategy[];
}

export interface SystemTemplate {
  name: string;
  description: string;
  riskLevel: RiskLevel;
  buckets: TemplateBucket[];
}

export const SYSTEM_TEMPLATES: SystemTemplate[] = [
  {
    name: "Conservative 20 / 30 / 50",
    description: "Capital preservation first, some growth on top.",
    riskLevel: "LOW",
    buckets: [
      { name: "Stocks", targetPercent: 20, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Funds & gold", targetPercent: 30, color: "#0EA5E9", assetTypes: ["FUND", "GOLD", "CURRENCY"] },
      { name: "Fixed income & money market", targetPercent: 50, color: "#6366F1", assetTypes: ["FIXED_INCOME", "CASH_LIKE"] },
    ],
  },
  {
    name: "Income 10 / 20 / 70",
    description: "Mostly T-bills, certificates and bonds for steady income.",
    riskLevel: "LOW",
    buckets: [
      { name: "Stocks", targetPercent: 10, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Funds & gold", targetPercent: 20, color: "#0EA5E9", assetTypes: ["FUND", "GOLD", "CURRENCY"] },
      { name: "Fixed income", targetPercent: 70, color: "#6366F1", assetTypes: ["FIXED_INCOME", "CASH_LIKE"] },
    ],
  },
  {
    name: "Classic 60 / 40",
    description: "The traditional growth vs. stability split.",
    riskLevel: "MEDIUM",
    buckets: [
      { name: "Equities", targetPercent: 60, color: "#16A34A", assetTypes: ["STOCK", "FUND"] },
      { name: "Fixed income, money market & gold", targetPercent: 40, color: "#6366F1", assetTypes: ["FIXED_INCOME", "CASH_LIKE", "GOLD", "CURRENCY"] },
    ],
  },
  {
    name: "Balanced 40 / 30 / 20 / 10",
    description: "Diversified across stocks, funds, fixed income and gold.",
    riskLevel: "MEDIUM",
    buckets: [
      { name: "Stocks", targetPercent: 40, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Equity funds", targetPercent: 30, color: "#0EA5E9", assetTypes: ["FUND"] },
      { name: "Fixed income & money market", targetPercent: 20, color: "#6366F1", assetTypes: ["FIXED_INCOME", "CASH_LIKE"] },
      { name: "Gold & currency", targetPercent: 10, color: "#F59E0B", assetTypes: ["GOLD", "CURRENCY"] },
    ],
  },
  {
    name: "Equal weight",
    description: "Same share for each asset class.",
    riskLevel: "MEDIUM",
    buckets: [
      { name: "Stocks", targetPercent: 25, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Funds", targetPercent: 25, color: "#0EA5E9", assetTypes: ["FUND"] },
      { name: "Fixed income & cash", targetPercent: 25, color: "#6366F1", assetTypes: ["FIXED_INCOME", "CASH_LIKE"] },
      { name: "Gold & currency", targetPercent: 25, color: "#F59E0B", assetTypes: ["GOLD", "CURRENCY"] },
    ],
  },
  {
    name: "50 / 30 / 20",
    description: "Half in stocks, a third in equity funds, the rest in safe assets.",
    riskLevel: "HIGH",
    buckets: [
      { name: "Stocks", targetPercent: 50, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Equity funds", targetPercent: 30, color: "#0EA5E9", assetTypes: ["FUND"] },
      { name: "Fixed income, money market & gold", targetPercent: 20, color: "#F59E0B", assetTypes: ["FIXED_INCOME", "CASH_LIKE", "GOLD", "CURRENCY"] },
    ],
  },
  {
    name: "Core & trading 30 / 20 / 30 / 20",
    description: "Long-term fundamental stocks, a trading sleeve, funds and a safety cushion.",
    riskLevel: "HIGH",
    buckets: [
      { name: "Fundamental stocks", targetPercent: 30, color: "#16A34A", assetTypes: ["STOCK"], strategies: ["FUNDAMENTAL"] },
      { name: "Technical trading", targetPercent: 20, color: "#F97316", assetTypes: [], strategies: ["TECHNICAL"] },
      { name: "Funds & gold", targetPercent: 30, color: "#0EA5E9", assetTypes: ["FUND", "GOLD", "CURRENCY"] },
      { name: "Fixed income & cash", targetPercent: 20, color: "#6366F1", assetTypes: ["FIXED_INCOME", "CASH_LIKE"] },
    ],
  },
  {
    name: "Growth 80 / 15 / 5",
    description: "Mostly equities with a small safety buffer.",
    riskLevel: "HIGH",
    buckets: [
      { name: "Stocks", targetPercent: 80, color: "#16A34A", assetTypes: ["STOCK"] },
      { name: "Funds & gold", targetPercent: 15, color: "#0EA5E9", assetTypes: ["FUND", "GOLD", "CURRENCY"] },
      { name: "Fixed income & cash", targetPercent: 5, color: "#6366F1", assetTypes: ["FIXED_INCOME", "CASH_LIKE"] },
    ],
  },
];

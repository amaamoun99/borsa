import { describe, expect, it } from "vitest";
import { computeAllocation, rebalanceDeltas, splitDeposit, type BucketDef } from "@/lib/portfolio/allocation";

const buckets: BucketDef[] = [
  { id: "s", name: "Stocks", targetPercent: 50, color: "", assetTypes: ["STOCK"], assetIds: [] },
  { id: "f", name: "Funds", targetPercent: 30, color: "", assetTypes: ["FUND"], assetIds: ["GOLDFUND"] },
  { id: "c", name: "Safe", targetPercent: 20, color: "", assetTypes: ["CASH_LIKE", "GOLD"], assetIds: [] },
];

describe("allocation 50/30/20", () => {
  const state = computeAllocation(
    [
      { assetId: "COMI", type: "STOCK", value: 6000 },
      { assetId: "MEYA", type: "FUND", value: 2000 },
      { assetId: "GOLDFUND", type: "GOLD", value: 1000 }, // explicit assignment → Funds
      { assetId: "MMF", type: "CASH_LIKE", value: 1000 },
    ],
    buckets,
  );

  it("computes actual weights and drift", () => {
    expect(state.total).toBe(10000);
    const [s, f, c] = state.buckets;
    expect(s.actualPercent).toBeCloseTo(60);
    expect(s.drift).toBeCloseTo(10);
    expect(s.driftValue).toBeCloseTo(1000);
    expect(f.value).toBe(3000);
    expect(c.actualPercent).toBeCloseTo(10);
  });

  it("splits a 10k deposit into underweight buckets only", () => {
    // new total 20k → targets 10k/6k/4k → needs 4k/3k/3k = exactly 10k
    const split = splitDeposit(state, 10000);
    expect(split.map((x) => x.amount)).toEqual([4000, 3000, 3000]);
  });

  it("never puts new money into an overweight bucket when the deposit is small", () => {
    // new total 11k → targets 5.5k/3.3k/2.2k → needs 0/300/1200 = 1500 ≥ 1000
    const split = splitDeposit(state, 1000);
    expect(split[0].amount).toBe(0);
    expect(split[1].amount).toBeCloseTo(200);
    expect(split[2].amount).toBeCloseTo(800);
  });

  it("gives buy/sell deltas for a full rebalance", () => {
    const deltas = rebalanceDeltas(state).map((x) => x.delta);
    expect(deltas[0]).toBeCloseTo(-1000);
    expect(deltas[1]).toBeCloseTo(0);
    expect(deltas[2]).toBeCloseTo(1000);
    expect(deltas.reduce((a, b) => a + b, 0)).toBeCloseTo(0);
  });

  it("keeps broker cash out of every bucket but inside the total", () => {
    const s = computeAllocation(
      [
        { assetId: "MMF", type: "CASH_LIKE", value: 1100, cost: 1000 },
        { assetId: null, type: "CASH_LIKE", value: 900 },
      ],
      buckets,
    );
    expect(s).toMatchObject({ total: 2000, cash: 900, unassignedValue: 0 });
    expect(s.buckets[2]).toMatchObject({ value: 1100, profit: 100, profitPct: 0.1 });
    expect(s.buckets[0].profitPct).toBeNull();
  });

  it("reports unassigned value separately", () => {
    const s = computeAllocation([{ assetId: "X", type: "STOCK", value: 100 }], [buckets[1]]);
    expect(s.unassignedValue).toBe(100);
    expect(s.total).toBe(0);
  });
});

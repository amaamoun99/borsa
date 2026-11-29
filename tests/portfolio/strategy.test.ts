import { describe, expect, it } from "vitest";
import { computeAllocation, splitDeposit, SYSTEM_TEMPLATES, type BucketDef } from "@/lib/portfolio/allocation";

const buckets: BucketDef[] = [
  { id: "f", name: "Fundamental", targetPercent: 30, color: "", assetTypes: ["STOCK"], strategies: ["FUNDAMENTAL"], assetIds: [] },
  { id: "t", name: "Technical", targetPercent: 20, color: "", assetTypes: [], strategies: ["TECHNICAL"], assetIds: [] },
  { id: "o", name: "Everything else", targetPercent: 50, color: "", assetTypes: ["FUND", "FIXED_INCOME", "GOLD", "CASH_LIKE"], assetIds: ["PINNED"] },
];

describe("strategy buckets", () => {
  const state = computeAllocation(
    [
      { assetId: "COMI", type: "STOCK", strategy: "FUNDAMENTAL", value: 3000 },
      { assetId: "FWRY", type: "STOCK", strategy: "TECHNICAL", value: 1500 },
      { assetId: "ETEL", type: "STOCK", strategy: null, value: 500 }, // unmarked → falls back to the STOCK type bucket
      { assetId: "PINNED", type: "STOCK", strategy: "TECHNICAL", value: 1000 }, // explicit assignment wins over strategy
      { assetId: "MMF", type: "CASH_LIKE", value: 4000 },
    ],
    buckets,
  );

  it("routes marked stocks by strategy, unmarked by type, pinned by assignment", () => {
    const v = Object.fromEntries(state.buckets.map((b) => [b.id, b.value]));
    expect(v).toEqual({ f: 3500, t: 1500, o: 5000 });
    expect(state.unassignedValue).toBe(0);
  });

  it("works with the deposit calculator (30% fundamental target)", () => {
    // total 10k → +2k deposit = 12k; targets 3.6k / 2.4k / 6k; needs 100 / 900 / 1000
    expect(splitDeposit(state, 2000).map((x) => Math.round(x.amount))).toEqual([100, 900, 1000]);
  });

  it("each system template lists a strategy in at most one bucket", () => {
    for (const t of SYSTEM_TEMPLATES) {
      const all = t.buckets.flatMap((b) => b.strategies ?? []);
      expect(new Set(all).size, t.name).toBe(all.length);
    }
  });
});

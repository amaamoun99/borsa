import { describe, expect, it } from "vitest";
import { PriceBook, summarize } from "@/lib/portfolio/engine";
import { SYSTEM_TEMPLATES } from "@/lib/portfolio/allocation";
import { riskMix } from "@/lib/portfolio/risk";
import type { AssetType } from "@/lib/portfolio/types";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("adjustments", () => {
  it("change cash and return but not net deposits", () => {
    const txs = [
      { id: "1", accountId: "a", type: "DEPOSIT" as const, amount: 10000, fees: 0, date: d("2026-01-01") },
      { id: "2", accountId: "a", type: "BUY" as const, assetId: "X", quantity: 100, price: 80, amount: 8000, fees: 0, date: d("2026-01-01") },
      // Real cash in the app is 3,000, not the implied 2,000 → +1,000 of past gains.
      { id: "3", accountId: "a", type: "ADJUSTMENT" as const, amount: 1000, fees: 0, date: d("2026-01-01") },
    ];
    const s = summarize(txs, new PriceBook([], txs), d("2026-02-01"));
    expect(s.netDeposits).toBe(10000);
    expect(s.cash).toBe(3000);
    expect(s.marketValue).toBe(11000);
    expect(s.totalReturn).toBe(1000);
  });

  it("can be negative", () => {
    const txs = [
      { id: "1", accountId: "a", type: "DEPOSIT" as const, amount: 500, fees: 0, date: d("2026-01-01") },
      { id: "2", accountId: "a", type: "ADJUSTMENT" as const, amount: -50, fees: 0, date: d("2026-01-01") },
    ];
    expect(summarize(txs, new PriceBook([]), d("2026-01-02")).cash).toBe(450);
  });
});

describe("riskMix", () => {
  it("weights by value and picks an overall level", () => {
    const m = riskMix([
      { risk: "LOW", value: 50 },
      { risk: "HIGH", value: 50 },
    ]);
    expect(m.share("LOW")).toBe(0.5);
    expect(m.score).toBe(2);
    expect(m.overall).toBe("MEDIUM");
    expect(riskMix([{ risk: "HIGH", value: 90 }, { risk: "LOW", value: 10 }]).overall).toBe("HIGH");
    expect(riskMix([]).overall).toBeNull();
  });
});

describe("system templates", () => {
  const ALL: AssetType[] = ["STOCK", "FUND", "FIXED_INCOME", "GOLD", "CASH_LIKE", "CURRENCY"];
  for (const t of SYSTEM_TEMPLATES) {
    it(`${t.name} sums to 100% and covers every asset type exactly once`, () => {
      expect(t.buckets.reduce((a, b) => a + b.targetPercent, 0)).toBe(100);
      const types = t.buckets.flatMap((b) => b.assetTypes).sort();
      expect(types).toEqual([...ALL].sort());
    });
  }
});

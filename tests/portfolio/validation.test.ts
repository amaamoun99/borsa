import { describe, expect, it } from "vitest";
import { computePositions, validateLedger } from "@/lib/portfolio/engine";
import type { TxInput } from "@/lib/portfolio/types";

const d = (s: string) => new Date(`${s}T12:00:00Z`);
let n = 0;
const tx = (p: Partial<TxInput> & Pick<TxInput, "type" | "amount" | "date">): TxInput => ({ id: `t${n++}`, accountId: "thndr", fees: 0, ...p });
const deposit = (amount: number, date: string, accountId = "thndr") => tx({ type: "DEPOSIT", amount, date: d(date), accountId });

describe("validateLedger", () => {
  it("accepts a normal history", () => {
    expect(validateLedger([deposit(1000, "2026-01-01"), tx({ type: "WITHDRAWAL", amount: 1000, date: d("2026-01-05") })])).toBeNull();
  });

  it("rejects withdrawing more than the broker's cash", () => {
    const p = validateLedger([deposit(1000, "2026-01-01"), tx({ type: "WITHDRAWAL", amount: 1500, date: d("2026-01-05") })]);
    expect(p).toEqual({ kind: "cash", accountId: "thndr", day: "2026-01-05", balance: -500 });
  });

  it("checks each broker separately (cash in Telda doesn't fund Thndr)", () => {
    const p = validateLedger([deposit(5000, "2026-01-01", "telda"), tx({ type: "WITHDRAWAL", amount: 100, date: d("2026-01-02") })]);
    expect(p?.kind).toBe("cash");
    expect(p?.accountId).toBe("thndr");
  });

  it("rejects buying without enough cash, including fees", () => {
    const p = validateLedger([deposit(1000, "2026-01-01"), tx({ type: "BUY", assetId: "X", quantity: 10, price: 100, amount: 1000, fees: 5, date: d("2026-01-02") })]);
    expect(p).toMatchObject({ kind: "cash", balance: -5 });
  });

  it("rejects selling shares you don't hold", () => {
    const p = validateLedger([deposit(1000, "2026-01-01"), tx({ type: "SELL", assetId: "X", quantity: 3, price: 10, amount: 30, date: d("2026-01-02") })]);
    expect(p).toMatchObject({ kind: "position", assetId: "X", quantity: -3 });
  });

  it("allows a same-day day trade, whatever order it was entered in", () => {
    const sell = tx({ type: "SELL", assetId: "X", quantity: 10, price: 110, amount: 1100, date: d("2026-01-02") });
    const buy = tx({ type: "BUY", assetId: "X", quantity: 10, price: 100, amount: 1000, date: d("2026-01-02") });
    expect(validateLedger([deposit(1000, "2026-01-01"), sell, buy])).toBeNull();
    // ...and replays it as buy-then-sell, so the profit is realised correctly.
    expect(computePositions([deposit(1000, "2026-01-01"), sell, buy]).get("thndr::X")?.realized).toBeCloseTo(100);
  });

  it("allows a withdrawal on the day a sale funds it", () => {
    const txs = [
      deposit(1000, "2026-01-01"),
      tx({ type: "BUY", assetId: "X", quantity: 10, price: 100, amount: 1000, date: d("2026-01-01") }),
      tx({ type: "WITHDRAWAL", amount: 1200, date: d("2026-02-01") }),
      tx({ type: "SELL", assetId: "X", quantity: 10, price: 120, amount: 1200, date: d("2026-02-01") }),
    ];
    expect(validateLedger(txs)).toBeNull();
  });

  it("allows tiny rounding differences", () => {
    expect(validateLedger([deposit(100, "2026-01-01"), tx({ type: "WITHDRAWAL", amount: 100.004, date: d("2026-01-02") })])).toBeNull();
  });
});

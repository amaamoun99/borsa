import { describe, expect, it } from "vitest";
import { buildHistory, computePositions, PriceBook, resolveTransfers, summarize, validateLedger, xirr } from "@/lib/portfolio/engine";
import type { TxInput } from "@/lib/portfolio/types";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
let n = 0;
const tx = (p: Partial<TxInput> & Pick<TxInput, "type" | "amount" | "date">): TxInput => ({
  id: `t${n++}`,
  accountId: "thndr",
  fees: 0,
  ...p,
});

describe("positions (weighted average cost)", () => {
  it("capitalises buy fees and realises P&L on partial sells", () => {
    const txs = [
      tx({ type: "DEPOSIT", amount: 10000, date: d("2026-01-01") }),
      tx({ type: "BUY", assetId: "COMI", quantity: 100, price: 50, amount: 5000, fees: 10, date: d("2026-01-02") }),
      tx({ type: "BUY", assetId: "COMI", quantity: 100, price: 60, amount: 6000, fees: 10, date: d("2026-01-03") }),
      tx({ type: "SELL", assetId: "COMI", quantity: 50, price: 70, amount: 3500, fees: 5, date: d("2026-01-04") }),
    ];
    const p = computePositions(txs).get("thndr::COMI")!;
    // avg cost = (5010 + 6010) / 200 = 55.1
    expect(p.quantity).toBe(150);
    expect(p.avgCost).toBeCloseTo(55.1, 6);
    expect(p.costBasis).toBeCloseTo(8265, 6);
    // realised = 3500 − 5 − 55.1 × 50 = 740
    expect(p.realized).toBeCloseTo(740, 6);
  });

  it("closes a position fully", () => {
    const txs = [
      tx({ type: "BUY", assetId: "X", quantity: 10, price: 10, amount: 100, date: d("2026-01-01") }),
      tx({ type: "SELL", assetId: "X", quantity: 10, price: 12, amount: 120, date: d("2026-01-02") }),
    ];
    const p = computePositions(txs).get("thndr::X")!;
    expect(p.quantity).toBe(0);
    expect(p.costBasis).toBe(0);
    expect(p.realized).toBeCloseTo(20, 6);
  });
});

describe("summary", () => {
  it("computes net deposits, value, cash and return across brokers", () => {
    const txs = [
      tx({ type: "DEPOSIT", amount: 10000, date: d("2026-01-01") }),
      tx({ type: "BUY", assetId: "COMI", quantity: 100, price: 50, amount: 5000, fees: 10, date: d("2026-01-02") }),
      tx({ accountId: "telda", type: "DEPOSIT", amount: 5000, date: d("2026-01-01") }),
      tx({ accountId: "telda", type: "BUY", assetId: "MEYA", quantity: 200, price: 25, amount: 5000, date: d("2026-01-02") }),
      tx({ type: "WITHDRAWAL", amount: 1000, date: d("2026-02-01") }),
    ];
    const book = new PriceBook(
      [
        { assetId: "COMI", date: d("2026-03-01"), price: 60 },
        { assetId: "MEYA", date: d("2026-03-01"), price: 27.5 },
      ],
      txs,
    );
    const s = summarize(txs, book, d("2026-03-01"));
    expect(s.netDeposits).toBe(14000);
    expect(s.cash).toBeCloseTo(10000 - 5010 - 1000, 6); // telda cash = 0
    expect(s.holdingsValue).toBeCloseTo(6000 + 5500, 6);
    expect(s.marketValue).toBeCloseTo(3990 + 11500, 6);
    expect(s.totalReturn).toBeCloseTo(15490 - 14000, 6);
    expect(s.unrealized).toBeCloseTo(990 + 500, 6);
    expect(s.cashByAccount.get("telda")).toBeCloseTo(0, 6);
  });

  it("falls back to last trade price when no price was entered", () => {
    const txs = [tx({ type: "BUY", assetId: "A", quantity: 10, price: 12, amount: 120, date: d("2026-01-01") })];
    const s = summarize(txs, new PriceBook([], txs), d("2026-02-01"));
    expect(s.holdingsValue).toBe(120);
  });
});

describe("summary as-of date", () => {
  it("counts everything dated today, even when stored later than the current time", () => {
    const txs = [
      tx({ type: "DEPOSIT", amount: 500, date: new Date("2026-03-01T12:00:00Z") }),
      tx({ type: "DEPOSIT", amount: 900, date: new Date("2026-03-02T12:00:00Z") }),
    ];
    const s = summarize(txs, new PriceBook([], txs), new Date("2026-03-01T08:00:00Z"));
    expect(s.cash).toBe(500);
    expect(s.netDeposits).toBe(500);
  });
});

describe("transfers between brokers", () => {
  const day = d("2026-01-01");
  const ledger = [
    tx({ type: "DEPOSIT", amount: 1000, date: day }),
    tx({ type: "BUY", assetId: "A", quantity: 10, price: 100, amount: 1000, date: day }),
    // Stored amounts are stale on purpose: the cost must come from the source position.
    tx({ type: "TRANSFER_OUT", assetId: "A", quantity: 4, amount: 1, date: d("2026-01-02"), transferId: "m" }),
    tx({ type: "TRANSFER_IN", accountId: "telda", assetId: "A", quantity: 4, amount: 1, date: d("2026-01-02"), transferId: "m" }),
  ];
  const all = resolveTransfers(ledger);
  const book = new PriceBook([{ assetId: "A", date: d("2026-01-02"), price: 110 }], all);

  it("moves units and cost without cash or realised P&L", () => {
    const p = computePositions(all);
    expect(p.get("thndr::A")).toMatchObject({ quantity: 6, costBasis: 600, realized: 0 });
    expect(p.get("telda::A")).toMatchObject({ quantity: 4, costBasis: 400 });
  });

  it("moves net deposits between accounts and leaves the total unchanged", () => {
    const total = summarize(all, book, d("2026-02-01"));
    expect(total).toMatchObject({ netDeposits: 1000, cash: 0, marketValue: 1100 });
    const dest = summarize(all.filter((t) => t.accountId === "telda"), book, d("2026-02-01"));
    expect(dest).toMatchObject({ netDeposits: 400, marketValue: 440, totalReturn: 40 });
    expect(buildHistory(all, book, d("2026-01-02")).at(-1)).toMatchObject({ netDeposits: 1000, value: 1100 });
  });

  it("rejects moving more than the source holds", () => {
    expect(validateLedger(ledger)).toBeNull();
    const tooMany = ledger.map((t) => (t.transferId ? { ...t, quantity: 11 } : t));
    expect(validateLedger(tooMany)).toMatchObject({ kind: "position", accountId: "thndr" });
  });
});

describe("xirr", () => {
  it("matches a known one-year return", () => {
    const r = xirr([
      { date: d("2025-01-01"), amount: -1000 },
      { date: d("2026-01-01"), amount: 1100 },
    ]);
    expect(r).toBeCloseTo(0.1, 3);
  });

  it("returns null without both signs", () => {
    expect(xirr([{ date: d("2025-01-01"), amount: -1000 }])).toBeNull();
  });
});

describe("history", () => {
  it("tracks value against deposits over time", () => {
    const txs = [
      tx({ type: "DEPOSIT", amount: 1000, date: d("2026-01-01") }),
      tx({ type: "BUY", assetId: "A", quantity: 10, price: 100, amount: 1000, date: d("2026-01-01") }),
    ];
    const book = new PriceBook([{ assetId: "A", date: d("2026-01-03"), price: 110 }], txs);
    const h = buildHistory(txs, book, d("2026-01-04"));
    expect(h).toHaveLength(4);
    expect(h[0]).toEqual({ date: "2026-01-01", netDeposits: 1000, value: 1000 });
    expect(h[3]).toEqual({ date: "2026-01-04", netDeposits: 1000, value: 1100 });
  });
});

import { describe, expect, it } from "vitest";
import { PriceBook, summarize, validateLedger } from "@/lib/portfolio/engine";
import { goldCostSplit, goldPurchase } from "@/lib/portfolio/gold";
import type { TxInput } from "@/lib/portfolio/types";

const date = new Date("2026-01-01T12:00:00Z");
const base = { accountId: "gold", date, fees: 0 };

describe("physical gold", () => {
  const buy = goldPurchase(10, 5000, 200);
  const txs: TxInput[] = [
    { ...base, id: "d", type: "DEPOSIT", amount: buy.total },
    { ...base, id: "b", type: "BUY", assetId: "G21", quantity: 10, price: 5000, amount: buy.amount, fees: buy.fees },
  ];
  const book = new PriceBook([{ assetId: "G21", date: new Date("2026-02-01T00:00:00Z"), price: 5500 }], txs);

  it("counts masna3ia as money put in, but not as value", () => {
    expect(buy).toEqual({ amount: 50000, fees: 2000, total: 52000 });
    const s = summarize(txs, book, new Date("2026-02-01T00:00:00Z"));
    expect(s).toMatchObject({ cash: 0, netDeposits: 52000, marketValue: 55000, totalReturn: 3000 });
    expect(validateLedger(txs)).toBeNull();
  });

  it("splits the held cost into gold and masna3ia, also after a partial sale", () => {
    expect(goldCostSplit(txs, "G21", 10, 52000)).toEqual({ making: 2000, paidPerGram: 5000, makingPerGram: 200 });
    expect(goldCostSplit(txs, "G21", 5, 26000)).toEqual({ making: 1000, paidPerGram: 5000, makingPerGram: 200 });
  });
});

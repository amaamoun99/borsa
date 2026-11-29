import type { TxInput } from "./types";

/** Gold you hold yourself lives in an account under this pseudo-broker, so the ledger covers it too. */
export const PHYSICAL_GOLD_BROKER = "Physical gold";
export const PHYSICAL_GOLD_COLOR = "#B45309";

export const GOLD_KARATS = [
  { symbol: "GOLD-24K", name: "Gold 24K (per gram)", label: "24K" },
  { symbol: "GOLD-21K", name: "Gold 21K (per gram)", label: "21K" },
  { symbol: "GOLD-18K", name: "Gold 18K (per gram)", label: "18K" },
] as const;

/** Money for a physical purchase. Masna3ia (workmanship) is charged per gram and is part of the cost. */
export function goldPurchase(grams: number, pricePerGram: number, makingPerGram: number) {
  const amount = grams * pricePerGram;
  const fees = grams * makingPerGram;
  return { amount, fees, total: amount + fees };
}

/**
 * Splits the cost of the grams still held into gold value and masna3ia. Sales take both out in
 * proportion, matching the engine's weighted average cost.
 */
export function goldCostSplit(txs: TxInput[], assetId: string, held: number, costBasis: number) {
  let bought = 0;
  let making = 0;
  for (const t of txs) {
    if (t.assetId !== assetId || t.type !== "BUY") continue;
    bought += t.quantity ?? 0;
    making += t.fees;
  }
  const makingHeld = bought > 0 ? Math.min(costBasis, (making * held) / bought) : 0;
  return {
    making: makingHeld,
    paidPerGram: held > 0 ? (costBasis - makingHeld) / held : 0,
    makingPerGram: held > 0 ? makingHeld / held : 0,
  };
}

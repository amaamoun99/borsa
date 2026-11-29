export type AssetType = "STOCK" | "FUND" | "FIXED_INCOME" | "GOLD" | "CASH_LIKE" | "CURRENCY";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
/** FUNDAMENTAL = buy and hold for years; TECHNICAL = short-term / day trading. */
export type Strategy = "FUNDAMENTAL" | "TECHNICAL" | "IPO";
export type TxType = "DEPOSIT" | "WITHDRAWAL" | "BUY" | "SELL" | "DIVIDEND" | "FEE" | "ADJUSTMENT" | "TRANSFER_IN" | "TRANSFER_OUT";

/**
 * Normalized transaction used by the engine.
 * - DEPOSIT / WITHDRAWAL / FEE: `amount` is the cash amount (positive).
 * - BUY / SELL: `amount` is gross value (quantity × price); `fees` are extra.
 * - DIVIDEND: `amount` is gross dividend; `fees` are withheld (e.g. tax).
 * - ADJUSTMENT: signed cash correction (e.g. gains/fees from before tracking started).
 *   It changes cash, not net deposits.
 * - TRANSFER_OUT / TRANSFER_IN: `quantity` units moved between broker accounts, no cash. `amount`
 *   is the cost basis that moves with them; it counts as money leaving one account's net deposits
 *   and entering the other's. The two legs share a `transferId`.
 */
export interface TxInput {
  id: string;
  accountId: string;
  type: TxType;
  assetId?: string | null;
  quantity?: number | null;
  price?: number | null;
  fees: number;
  amount: number;
  date: Date;
  transferId?: string | null;
}

export interface AssetInfo {
  id: string;
  symbol: string;
  name: string;
  type: AssetType;
  riskLevel?: RiskLevel;
}

export interface PricePoint {
  assetId: string;
  date: Date;
  price: number;
}

export interface Position {
  accountId: string;
  assetId: string;
  quantity: number;
  costBasis: number;
  avgCost: number;
  realized: number;
  dividends: number;
}

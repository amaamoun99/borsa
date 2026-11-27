export type AssetType = "STOCK" | "FUND" | "GOLD" | "CASH_LIKE";
export type TxType = "DEPOSIT" | "WITHDRAWAL" | "BUY" | "SELL" | "DIVIDEND" | "FEE";

/**
 * Normalized transaction used by the engine.
 * - DEPOSIT / WITHDRAWAL / FEE: `amount` is the cash amount (positive).
 * - BUY / SELL: `amount` is gross value (quantity × price); `fees` are extra.
 * - DIVIDEND: `amount` is gross dividend; `fees` are withheld (e.g. tax).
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
}

export interface AssetInfo {
  id: string;
  symbol: string;
  name: string;
  type: AssetType;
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

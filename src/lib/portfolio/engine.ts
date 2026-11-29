import type { PricePoint, Position, TxInput } from "./types";

const EPS = 1e-9;

export function sortTx(txs: TxInput[]): TxInput[] {
  // Stable order: by date; on the same day money comes in first, then buys before sells
  // (so a same-day buy-then-sell day trade replays correctly), then money going out.
  const rank: Record<string, number> = { DEPOSIT: 0, ADJUSTMENT: 1, DIVIDEND: 2, BUY: 3, TRANSFER_OUT: 3.1, TRANSFER_IN: 3.2, SELL: 4, FEE: 5, WITHDRAWAL: 6 };
  return [...txs].sort((a, b) => a.date.getTime() - b.date.getTime() || rank[a.type] - rank[b.type]);
}

/** Cash effect of a transaction on the broker wallet. */
export function cashEffect(tx: TxInput): number {
  switch (tx.type) {
    case "DEPOSIT":
      return tx.amount;
    case "WITHDRAWAL":
      return -tx.amount;
    case "BUY":
      return -(tx.amount + tx.fees);
    case "SELL":
      return tx.amount - tx.fees;
    case "DIVIDEND":
      return tx.amount - tx.fees;
    case "FEE":
      return -tx.amount;
    case "ADJUSTMENT":
      return tx.amount;
    case "TRANSFER_IN":
    case "TRANSFER_OUT":
      return 0;
  }
}

/** Signed change in units held (0 for transactions that don't move units). */
export function quantityEffect(tx: TxInput): number {
  if (tx.type === "BUY" || tx.type === "TRANSFER_IN") return tx.quantity ?? 0;
  if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") return -(tx.quantity ?? 0);
  return 0;
}

/** Effect on net deposits (money you put in minus money you took out, including units moved). */
export function depositEffect(tx: TxInput): number {
  if (tx.type === "DEPOSIT") return tx.amount;
  if (tx.type === "WITHDRAWAL") return -tx.amount;
  if (tx.type === "TRANSFER_IN") return tx.amount;
  if (tx.type === "TRANSFER_OUT") return -tx.amount;
  return 0;
}

const posKey = (accountId: string, assetId: string) => `${accountId}::${assetId}`;

/**
 * Replays transactions with the weighted-average cost method.
 * Buy fees are capitalised into cost; sell fees reduce realised P&L.
 * A transfer moves units at the source's average cost without realising anything; `moved` collects
 * that cost per transferId.
 */
export function computePositions(txs: TxInput[], moved: Map<string, number> = new Map()): Map<string, Position> {
  const positions = new Map<string, Position>();
  for (const tx of sortTx(txs)) {
    if (!tx.assetId) continue;
    if (tx.type !== "DIVIDEND" && quantityEffect(tx) === 0) continue;
    const key = posKey(tx.accountId, tx.assetId);
    let p = positions.get(key);
    if (!p) {
      p = { accountId: tx.accountId, assetId: tx.assetId, quantity: 0, costBasis: 0, avgCost: 0, realized: 0, dividends: 0 };
      positions.set(key, p);
    }
    const qty = tx.quantity ?? 0;
    if (tx.type === "BUY") {
      p.quantity += qty;
      p.costBasis += tx.amount + tx.fees;
    } else if (tx.type === "TRANSFER_IN") {
      p.quantity += qty;
      p.costBasis += (tx.transferId ? moved.get(tx.transferId) : undefined) ?? tx.amount;
    } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
      const outQty = Math.min(qty, p.quantity);
      const avg = p.quantity > EPS ? p.costBasis / p.quantity : 0;
      if (tx.type === "SELL") p.realized += tx.amount - tx.fees - avg * outQty;
      else if (tx.transferId) moved.set(tx.transferId, avg * outQty);
      p.costBasis -= avg * outQty;
      p.quantity -= outQty;
      if (p.quantity < EPS) {
        p.quantity = 0;
        p.costBasis = 0;
      }
    } else {
      p.dividends += tx.amount - tx.fees;
    }
    p.avgCost = p.quantity > EPS ? p.costBasis / p.quantity : 0;
  }
  return positions;
}

/**
 * Sets both legs of every transfer to the source's current cost basis, so editing an earlier buy
 * carries through. Run on the full ledger, before filtering by account.
 */
export function resolveTransfers(txs: TxInput[]): TxInput[] {
  const moved = new Map<string, number>();
  computePositions(txs, moved);
  return txs.map((t) => {
    const cost = t.transferId ? moved.get(t.transferId) : undefined;
    return cost === undefined ? t : { ...t, amount: cost };
  });
}

/**
 * Price lookup: latest known price on or before a date. Known prices come from the
 * price table plus the execution price of every buy/sell (so a fresh buy is valued at cost).
 */
export class PriceBook {
  private series = new Map<string, { t: number; price: number }[]>();

  constructor(prices: PricePoint[], txs: TxInput[] = []) {
    const add = (assetId: string, date: Date, price: number) => {
      if (!(price > 0)) return;
      const arr = this.series.get(assetId) ?? [];
      arr.push({ t: startOfDay(date).getTime(), price });
      this.series.set(assetId, arr);
    };
    // Trades first so that an explicit price on the same day wins (pushed later, sorted stably).
    for (const tx of txs) if (tx.assetId && tx.price && (tx.type === "BUY" || tx.type === "SELL")) add(tx.assetId, tx.date, tx.price);
    for (const p of prices) add(p.assetId, p.date, p.price);
    for (const arr of this.series.values()) arr.sort((a, b) => a.t - b.t);
  }

  priceAt(assetId: string, date: Date): number | null {
    const arr = this.series.get(assetId);
    if (!arr || arr.length === 0) return null;
    const t = startOfDay(date).getTime();
    let lo = 0;
    let hi = arr.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].t <= t) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans === -1 ? null : arr[ans].price;
  }

  latest(assetId: string): { price: number; date: Date } | null {
    const arr = this.series.get(assetId);
    if (!arr || arr.length === 0) return null;
    const last = arr[arr.length - 1];
    return { price: last.price, date: new Date(last.t) };
  }
}

export function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export interface HoldingRow extends Position {
  price: number | null;
  marketValue: number;
  unrealized: number;
  unrealizedPct: number;
}

export interface Summary {
  netDeposits: number;
  totalDeposits: number;
  totalWithdrawals: number;
  cash: number;
  holdingsValue: number;
  marketValue: number;
  totalReturn: number;
  returnPct: number;
  realized: number;
  unrealized: number;
  dividends: number;
  fees: number;
  xirr: number | null;
  holdings: HoldingRow[];
  cashByAccount: Map<string, number>;
}

export function summarize(txs: TxInput[], book: PriceBook, asOf: Date = new Date()): Summary {
  // Compare calendar days: dated entries are stored at 12:00 UTC, so a time comparison would
  // hide today's transactions until noon.
  const lastDay = startOfDay(asOf).getTime();
  const inScope = txs.filter((t) => startOfDay(t.date).getTime() <= lastDay);
  const positions = computePositions(inScope);
  let netDeposits = 0;
  let totalDeposits = 0;
  let totalWithdrawals = 0;
  let fees = 0;
  const cashByAccount = new Map<string, number>();
  for (const tx of inScope) {
    netDeposits += depositEffect(tx);
    if (tx.type === "DEPOSIT") totalDeposits += tx.amount;
    if (tx.type === "WITHDRAWAL") totalWithdrawals += tx.amount;
    fees += tx.type === "FEE" ? tx.amount : tx.type === "BUY" || tx.type === "SELL" ? tx.fees : 0;
    cashByAccount.set(tx.accountId, (cashByAccount.get(tx.accountId) ?? 0) + cashEffect(tx));
  }
  const cash = [...cashByAccount.values()].reduce((a, b) => a + b, 0);

  const holdings: HoldingRow[] = [];
  let holdingsValue = 0;
  let realized = 0;
  let unrealized = 0;
  let dividends = 0;
  for (const p of positions.values()) {
    realized += p.realized;
    dividends += p.dividends;
    const price = book.priceAt(p.assetId, asOf);
    const mv = p.quantity * (price ?? p.avgCost);
    const u = p.quantity > 0 ? mv - p.costBasis : 0;
    holdingsValue += mv;
    unrealized += u;
    holdings.push({ ...p, price, marketValue: mv, unrealized: u, unrealizedPct: p.costBasis > 0 ? u / p.costBasis : 0 });
  }

  const marketValue = holdingsValue + cash;
  const totalReturn = marketValue - netDeposits;
  const flows = inScope.filter((t) => depositEffect(t) !== 0).map((t) => ({ date: t.date, amount: -depositEffect(t) }));
  if (marketValue > 0) flows.push({ date: asOf, amount: marketValue });

  return {
    netDeposits,
    totalDeposits,
    totalWithdrawals,
    cash,
    holdingsValue,
    marketValue,
    totalReturn,
    returnPct: totalDeposits > 0 || netDeposits > 0 ? totalReturn / Math.max(netDeposits, EPS) : 0,
    realized,
    unrealized,
    dividends,
    fees,
    xirr: xirr(flows),
    holdings: holdings.sort((a, b) => b.marketValue - a.marketValue),
    cashByAccount,
  };
}

/** Annualised money-weighted return. Flows: negative = money in, positive = money out / final value. */
export function xirr(flows: { date: Date; amount: number }[]): number | null {
  if (flows.length < 2) return null;
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
  const t0 = Math.min(...flows.map((f) => f.date.getTime()));
  const years = flows.map((f) => (f.date.getTime() - t0) / (365 * 24 * 3600 * 1000));
  if (Math.max(...years) < 1 / 365) return null;
  const npv = (r: number) => flows.reduce((s, f, i) => s + f.amount / Math.pow(1 + r, years[i]), 0);

  // Bisection on a wide bracket: robust and fast enough for personal portfolios.
  let lo = -0.9999;
  let hi = 100;
  let fLo = npv(lo);
  const fHi = npv(hi);
  if (fLo * fHi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-7) return mid;
    if (fLo * fMid < 0) hi = mid;
    else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

export interface HistoryPoint {
  date: string; // YYYY-MM-DD
  netDeposits: number;
  value: number;
}

/** Daily (or weekly for long ranges) series of portfolio value vs. net deposits. */
export function buildHistory(txs: TxInput[], book: PriceBook, end: Date = new Date()): HistoryPoint[] {
  const sorted = sortTx(txs);
  if (sorted.length === 0) return [];
  const start = startOfDay(sorted[0].date);
  const last = startOfDay(end);
  const days = Math.round((last.getTime() - start.getTime()) / 86400000);
  const step = days > 730 ? 7 : 1;

  const qty = new Map<string, number>();
  let cash = 0;
  let net = 0;
  let i = 0;
  const out: HistoryPoint[] = [];
  for (let d = 0; d <= days; d += step) {
    const day = new Date(start.getTime() + d * 86400000);
    const isLast = d + step > days;
    const cutoff = isLast ? last : day;
    while (i < sorted.length && startOfDay(sorted[i].date).getTime() <= cutoff.getTime()) {
      const tx = sorted[i++];
      cash += cashEffect(tx);
      net += depositEffect(tx);
      const q = quantityEffect(tx);
      // Not clamped at 0: a same-day transfer pair must net out whichever leg comes first.
      if (tx.assetId && q !== 0) qty.set(tx.assetId, (qty.get(tx.assetId) ?? 0) + q);
    }
    let value = cash;
    for (const [assetId, q] of qty) if (q > 0) value += q * (book.priceAt(assetId, cutoff) ?? 0);
    out.push({ date: cutoff.toISOString().slice(0, 10), netDeposits: round2(net), value: round2(value) });
    if (isLast) break;
  }
  return out;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export type LedgerProblem =
  | { kind: "cash"; accountId: string; day: string; balance: number }
  | { kind: "position"; accountId: string; assetId: string; day: string; quantity: number };

const dayKey = (d: Date) => startOfDay(d).toISOString().slice(0, 10);

/**
 * Checks that every broker account stays solvent: at the end of each day its cash is not
 * negative and no position is short. Checking per day (not per transaction) lets a same-day
 * buy-then-sell or sell-to-fund-a-buy pass regardless of entry order. Returns the first problem.
 */
export function validateLedger(txs: TxInput[]): LedgerProblem | null {
  const byAccount = new Map<string, TxInput[]>();
  for (const t of txs) byAccount.set(t.accountId, [...(byAccount.get(t.accountId) ?? []), t]);
  let first: LedgerProblem | null = null;
  const consider = (p: LedgerProblem) => {
    if (!first || p.day < first.day) first = p;
  };
  for (const [accountId, list] of byAccount) {
    const sorted = sortTx(list);
    let cash = 0;
    const qty = new Map<string, number>();
    for (let i = 0; i < sorted.length; ) {
      const day = dayKey(sorted[i].date);
      while (i < sorted.length && dayKey(sorted[i].date) === day) {
        const t = sorted[i++];
        cash += cashEffect(t);
        const q = quantityEffect(t);
        if (t.assetId && q !== 0) qty.set(t.assetId, (qty.get(t.assetId) ?? 0) + q);
      }
      if (cash < -0.005) {
        consider({ kind: "cash", accountId, day, balance: cash });
        break;
      }
      const short = [...qty].find(([, q]) => q < -1e-6);
      if (short) {
        consider({ kind: "position", accountId, assetId: short[0], day, quantity: short[1] });
        break;
      }
    }
  }
  return first;
}

/** Cash per account and shares per account+asset as of a date (inclusive), for form hints. */
export function balancesAsOf(txs: TxInput[], asOf: Date) {
  const cutoff = startOfDay(asOf).getTime();
  const cash = new Map<string, number>();
  const qty = new Map<string, number>();
  for (const t of txs) {
    if (startOfDay(t.date).getTime() > cutoff) continue;
    cash.set(t.accountId, (cash.get(t.accountId) ?? 0) + cashEffect(t));
    const q = quantityEffect(t);
    if (t.assetId && q !== 0) {
      const k = `${t.accountId}::${t.assetId}`;
      qty.set(k, (qty.get(k) ?? 0) + q);
    }
  }
  return { cash, qty };
}

import "server-only";
import { db } from "@/lib/db";
import { buildHistory, PriceBook, summarize } from "./engine";
import type { AssetInfo, Strategy, TxInput } from "./types";

export async function loadPortfolio(userId: string, opts: { accountId?: string } = {}) {
  const accounts = await db.brokerAccount.findMany({
    where: { userId },
    include: { broker: true },
    orderBy: { createdAt: "asc" },
  });
  const accountIds = opts.accountId ? accounts.filter((a) => a.id === opts.accountId).map((a) => a.id) : accounts.map((a) => a.id);

  const rows = await db.transaction.findMany({ where: { accountId: { in: accountIds } }, orderBy: { date: "asc" } });
  const txs: TxInput[] = rows.map((r) => ({
    id: r.id,
    accountId: r.accountId,
    type: r.type,
    assetId: r.assetId,
    quantity: r.quantity ? Number(r.quantity) : null,
    price: r.price ? Number(r.price) : null,
    fees: Number(r.fees),
    amount: Number(r.amount),
    date: r.date,
  }));

  const assetIds = [...new Set(txs.map((t) => t.assetId).filter(Boolean))] as string[];
  const [assetRows, priceRows, settingRows] = await Promise.all([
    db.asset.findMany({ where: { id: { in: assetIds } } }),
    db.price.findMany({ where: { assetId: { in: assetIds } } }),
    db.userAsset.findMany({ where: { userId } }),
  ]);
  /** Fundamental / technical marking per asset, for this user. */
  const strategies = new Map<string, Strategy>(settingRows.filter((s) => s.strategy).map((s) => [s.assetId, s.strategy!]));
  // The user's own type/risk overrides win over the shared asset's defaults.
  const overrides = new Map(settingRows.map((s) => [s.assetId, s]));
  const assets = new Map<string, AssetInfo>(
    assetRows.map((a) => {
      const o = overrides.get(a.id);
      return [a.id, { id: a.id, symbol: a.symbol, name: a.name, type: o?.type ?? a.type, riskLevel: o?.riskLevel ?? a.riskLevel }];
    }),
  );
  const book = new PriceBook(
    priceRows.map((p) => ({ assetId: p.assetId, date: p.date, price: Number(p.price) })),
    txs,
  );
  const now = new Date();
  const summary = summarize(txs, book, now);
  const history = buildHistory(txs, book, now);

  return { accounts, txs, assets, book, summary, history, strategies };
}

export type Portfolio = Awaited<ReturnType<typeof loadPortfolio>>;

/** Per-broker breakdown: net deposits vs current value. */
export function perAccount(p: Portfolio) {
  return p.accounts.map((acc) => {
    const own = p.txs.filter((t) => t.accountId === acc.id);
    const s = summarize(own, p.book);
    return {
      id: acc.id,
      name: acc.nickname,
      broker: acc.broker.name,
      color: acc.broker.color,
      netDeposits: s.netDeposits,
      value: s.marketValue,
      totalReturn: s.totalReturn,
      returnPct: s.returnPct,
      cash: s.cash,
      currency: acc.currency,
    };
  });
}

/** Holdings merged across brokers (same asset in Thndr + Telda becomes one row). */
export function mergedHoldings(p: Portfolio) {
  const map = new Map<string, { assetId: string; quantity: number; costBasis: number; marketValue: number; realized: number; price: number | null; accounts: string[] }>();
  for (const h of p.summary.holdings) {
    if (h.quantity <= 0 && h.realized === 0) continue;
    const m = map.get(h.assetId) ?? { assetId: h.assetId, quantity: 0, costBasis: 0, marketValue: 0, realized: 0, price: h.price, accounts: [] };
    m.quantity += h.quantity;
    m.costBasis += h.costBasis;
    m.marketValue += h.marketValue;
    m.realized += h.realized;
    if (h.quantity > 0) m.accounts.push(h.accountId);
    map.set(h.assetId, m);
  }
  const total = p.summary.marketValue || 1;
  return [...map.values()]
    .map((m) => {
      const asset = p.assets.get(m.assetId)!;
      const unrealized = m.marketValue - m.costBasis;
      return {
        ...m,
        asset,
        avgCost: m.quantity > 0 ? m.costBasis / m.quantity : 0,
        unrealized,
        unrealizedPct: m.costBasis > 0 ? unrealized / m.costBasis : 0,
        weight: m.marketValue / total,
        strategy: p.strategies.get(m.assetId) ?? null,
        priceDate: p.book.latest(m.assetId)?.date ?? null,
      };
    })
    .sort((a, b) => b.marketValue - a.marketValue);
}

export type StrategyKey = Strategy | "NONE";

/**
 * Stocks grouped by fundamental / technical / not marked. Includes closed positions so that
 * realised P&L from trading shows up even after a position is sold.
 */
export function strategyBreakdown(holdings: ReturnType<typeof mergedHoldings>) {
  const keys: StrategyKey[] = ["FUNDAMENTAL", "TECHNICAL", "NONE"];
  const groups = Object.fromEntries(keys.map((k) => [k, { value: 0, cost: 0, unrealized: 0, realized: 0, open: 0 }])) as Record<
    StrategyKey,
    { value: number; cost: number; unrealized: number; realized: number; open: number }
  >;
  for (const h of holdings) {
    if (h.asset.type !== "STOCK") continue;
    const g = groups[h.strategy ?? "NONE"];
    g.value += h.marketValue;
    g.cost += h.costBasis;
    g.unrealized += h.quantity > 0 ? h.unrealized : 0;
    g.realized += h.realized;
    if (h.quantity > 0) g.open += 1;
  }
  const stocksValue = keys.reduce((s, k) => s + groups[k].value, 0);
  return { groups, stocksValue, keys };
}

import "server-only";
import { db } from "@/lib/db";
import { fmtDate, fmtMoney, fmtNum } from "@/lib/format";
import { balancesAsOf, validateLedger } from "./engine";
import type { TxInput } from "./types";

type Row = Awaited<ReturnType<typeof db.transaction.findMany>>[number];

export function toTxInput(r: Pick<Row, "id" | "accountId" | "type" | "assetId" | "quantity" | "price" | "fees" | "amount" | "date" | "transferId">): TxInput {
  return {
    id: r.id,
    accountId: r.accountId,
    type: r.type,
    assetId: r.assetId,
    quantity: r.quantity != null ? Number(r.quantity) : null,
    price: r.price != null ? Number(r.price) : null,
    fees: Number(r.fees),
    amount: Number(r.amount),
    date: r.date,
    transferId: r.transferId,
  };
}

/**
 * Validates the user's ledger as it would be after a change (adding/replacing one transaction
 * and/or removing some). Returns a user-facing error message, or null when everything stays solvent.
 */
export async function checkLedgerChange(userId: string, change: { upsert?: TxInput[]; removeIds?: string[] }): Promise<string | null> {
  const accounts = await db.brokerAccount.findMany({ where: { userId }, select: { id: true, nickname: true, currency: true } });
  const rows = await db.transaction.findMany({ where: { accountId: { in: accounts.map((a) => a.id) } } });
  const before = rows.map(toTxInput);
  let txs = before;
  if (change.removeIds) txs = txs.filter((t) => !change.removeIds!.includes(t.id));
  if (change.upsert?.length) {
    const ids = new Set(change.upsert.map((t) => t.id));
    txs = [...txs.filter((t) => !ids.has(t.id)), ...change.upsert];
  }

  const problem = validateLedger(txs);
  if (!problem) return null;
  // Older data may already be out of balance. Only block changes that create a problem
  // or make an existing one worse, so the user can still edit their way out of it.
  const old = validateLedger(before);
  if (
    old &&
    old.kind === problem.kind &&
    old.accountId === problem.accountId &&
    old.day <= problem.day &&
    (problem.kind === "cash" ? problem.balance >= (old as typeof problem).balance - 0.005 : problem.quantity >= (old as typeof problem).quantity - 1e-6)
  )
    return null;
  const acc = accounts.find((a) => a.id === problem.accountId);
  const name = acc?.nickname ?? "this broker";
  const when = fmtDate(problem.day);
  if (problem.kind === "cash") {
    return `Not enough cash in ${name}: on ${when} its cash would drop to ${fmtMoney(problem.balance, acc?.currency)}. Add a deposit first, or lower the amount.`;
  }
  const asset = await db.asset.findUnique({ where: { id: problem.assetId }, select: { symbol: true } });
  return `You don't hold enough ${asset?.symbol ?? "units"} in ${name}: on ${when} you'd be ${fmtNum(-problem.quantity)} short. Check the quantity or add the missing buy first.`;
}

/** Current cash per account and shares per account+asset, for live hints in the transaction form. */
export async function loadBalances(userId: string, excludeId?: string) {
  const rows = await db.transaction.findMany({ where: { account: { userId }, ...(excludeId ? { id: { not: excludeId } } : {}) } });
  // Far-future cutoff = include everything, including future-dated entries.
  const { cash, qty } = balancesAsOf(rows.map(toTxInput), new Date("2999-12-31"));
  return { cash: Object.fromEntries(cash), qty: Object.fromEntries(qty) };
}

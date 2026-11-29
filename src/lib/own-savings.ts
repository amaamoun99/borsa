import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { GOLD_KARATS, goldPurchase } from "@/lib/portfolio/gold";
import { checkLedgerChange } from "@/lib/portfolio/ledger-check";
import { CURRENCIES, OWN_KIND, type OwnKind } from "@/lib/portfolio/savings";

type Client = Prisma.TransactionClient;

/** The shared asset (and the user's own-savings account), created the first time they're used. */
async function target(client: Client, userId: string, kind: OwnKind, symbol: string) {
  const exchange = kind === "gold" ? "EGX" : "FX";
  const name = (kind === "gold" ? GOLD_KARATS : CURRENCIES).find((x) => x.symbol === symbol)!.name;
  const asset =
    (await client.asset.findFirst({ where: { symbol, exchange, ownerId: null } })) ??
    (await client.asset.create({ data: { symbol, name, exchange, type: kind === "gold" ? "GOLD" : "CURRENCY", riskLevel: "MEDIUM" } }));
  const { broker: brokerName, color } = OWN_KIND[kind];
  const broker = await client.broker.upsert({ where: { name: brokerName }, update: {}, create: { name: brokerName, color } });
  const account =
    (await client.brokerAccount.findFirst({ where: { userId, brokerId: broker.id } })) ??
    (await client.brokerAccount.create({ data: { userId, brokerId: broker.id, nickname: brokerName } }));
  return { asset, account };
}

export type OwnPurchase = {
  kind: OwnKind;
  symbol: string;
  quantity: number; // grams, or units of the currency
  price: number; // EGP per gram / per unit when bought
  makingPerUnit?: number; // masna3ia per gram
  todayPrice?: number;
  date: string; // YYYY-MM-DD
  note?: string;
};

/**
 * Savings are paid for from your own pocket: a deposit of the total and a buy, linked so they are
 * deleted together. The account never holds cash.
 */
export async function addOwnHolding(client: Client, userId: string, p: OwnPurchase) {
  const { asset, account } = await target(client, userId, p.kind, p.symbol);
  const { amount, fees, total } = goldPurchase(p.quantity, p.price, p.makingPerUnit ?? 0);
  const link = { accountId: account.id, date: new Date(`${p.date}T12:00:00Z`), transferId: randomUUID(), note: p.note || OWN_KIND[p.kind].broker };
  await client.transaction.create({ data: { ...link, type: "DEPOSIT", amount: total } });
  await client.transaction.create({ data: { ...link, type: "BUY", assetId: asset.id, quantity: p.quantity, price: p.price, amount, fees } });
  if (p.todayPrice) {
    const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
    await client.price.upsert({
      where: { assetId_date: { assetId: asset.id, date: today } },
      update: { price: p.todayPrice, source: "MANUAL" },
      create: { assetId: asset.id, date: today, price: p.todayPrice },
    });
  }
}

export type OwnSale = { kind: OwnKind; symbol: string; quantity: number; price: number; deductions?: number; date: string; note?: string };

/** A sale and the matching withdrawal of what you actually received. Returns an error message or null. */
export async function sellOwnHolding(userId: string, s: OwnSale): Promise<string | null> {
  const amount = s.quantity * s.price;
  const fees = s.deductions ?? 0;
  if (fees >= amount) return "Deductions can't be as large as the sale";
  const { asset, account } = await target(db, userId, s.kind, s.symbol);
  const link = { accountId: account.id, date: new Date(`${s.date}T12:00:00Z`), transferId: randomUUID(), note: s.note || `${OWN_KIND[s.kind].broker} sale` };
  const sell = { ...link, type: "SELL" as const, assetId: asset.id, quantity: s.quantity, price: s.price, amount, fees };
  const out = { ...link, type: "WITHDRAWAL" as const, amount: amount - fees, fees: 0 };
  const problem = await checkLedgerChange(userId, {
    upsert: [
      { id: "__sell__", ...sell },
      { id: "__out__", ...out },
    ],
  });
  if (problem) return problem;
  await db.transaction.createMany({ data: [sell, out] });
  return null;
}

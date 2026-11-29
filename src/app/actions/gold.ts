"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { GOLD_KARATS, goldPurchase, PHYSICAL_GOLD_BROKER, PHYSICAL_GOLD_COLOR } from "@/lib/portfolio/gold";
import { checkLedgerChange } from "@/lib/portfolio/ledger-check";
import type { FormState } from "./data";

const positive = (label: string) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).finite().positive(`${label} must be more than 0`);
const optional = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().finite().min(0).optional());

const base = {
  symbol: z.enum(["GOLD-24K", "GOLD-21K", "GOLD-18K"], { errorMap: () => ({ message: "Choose the karat" }) }),
  grams: positive("Grams"),
  pricePerGram: positive("Price per gram"),
  date: z.string().min(1, "Pick a date"),
  note: z.string().max(300).optional(),
};
const buySchema = z.object({ ...base, makingPerGram: optional, todayPrice: optional });
const sellSchema = z.object({ ...base, deductions: optional });

/** The shared per-gram asset for a karat, created the first time it's used. */
async function goldAsset(symbol: string) {
  const found = await db.asset.findFirst({ where: { symbol, exchange: "EGX", ownerId: null } });
  if (found) return found;
  const name = GOLD_KARATS.find((k) => k.symbol === symbol)!.name;
  return db.asset.create({ data: { symbol, name, type: "GOLD", riskLevel: "MEDIUM", exchange: "EGX" } });
}

async function physicalAccount(userId: string) {
  const broker = await db.broker.upsert({
    where: { name: PHYSICAL_GOLD_BROKER },
    update: {},
    create: { name: PHYSICAL_GOLD_BROKER, color: PHYSICAL_GOLD_COLOR },
  });
  const found = await db.brokerAccount.findFirst({ where: { userId, brokerId: broker.id } });
  return found ?? db.brokerAccount.create({ data: { userId, brokerId: broker.id, nickname: PHYSICAL_GOLD_BROKER } });
}

/**
 * Physical gold is paid for from your own pocket: a deposit of the total and a buy, linked so they
 * are deleted together. The account never holds cash.
 */
export async function buyGold(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = buySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const [asset, account] = await Promise.all([goldAsset(v.symbol), physicalAccount(user.id)]);
  const { amount, fees, total } = goldPurchase(v.grams, v.pricePerGram, v.makingPerGram ?? 0);
  const link = { accountId: account.id, date: new Date(`${v.date}T12:00:00Z`), transferId: randomUUID(), note: v.note || "Physical gold" };
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");

  await db.$transaction([
    db.transaction.create({ data: { ...link, type: "DEPOSIT", amount: total } }),
    db.transaction.create({ data: { ...link, type: "BUY", assetId: asset.id, quantity: v.grams, price: v.pricePerGram, amount, fees } }),
    ...(v.todayPrice
      ? [
          db.price.upsert({
            where: { assetId_date: { assetId: asset.id, date: today } },
            update: { price: v.todayPrice, source: "MANUAL" },
            create: { assetId: asset.id, date: today, price: v.todayPrice },
          }),
        ]
      : []),
  ]);
  revalidatePath("/", "layout");
  return { ok: `Added ${v.grams} g of ${v.symbol.replace("GOLD-", "")} gold` };
}

/** A sale and the matching withdrawal of what you actually received. */
export async function sellGold(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = sellSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const [asset, account] = await Promise.all([goldAsset(v.symbol), physicalAccount(user.id)]);
  const amount = v.grams * v.pricePerGram;
  const fees = v.deductions ?? 0;
  if (fees >= amount) return { error: "Deductions can't be as large as the sale" };

  const date = new Date(`${v.date}T12:00:00Z`);
  const link = { accountId: account.id, date, transferId: randomUUID(), note: v.note || "Physical gold sale" };
  const sell = { ...link, type: "SELL" as const, assetId: asset.id, quantity: v.grams, price: v.pricePerGram, amount, fees };
  const out = { ...link, type: "WITHDRAWAL" as const, amount: amount - fees, fees: 0 };
  const problem = await checkLedgerChange(user.id, {
    upsert: [
      { id: "__sell__", ...sell },
      { id: "__out__", ...out },
    ],
  });
  if (problem) return { error: problem };

  await db.transaction.createMany({ data: [sell, out] });
  revalidatePath("/", "layout");
  return { ok: `Sold ${v.grams} g` };
}

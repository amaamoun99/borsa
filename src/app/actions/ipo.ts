"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { checkLedgerChange, toTxInput } from "@/lib/portfolio/ledger-check";
import { OWN_BROKERS } from "@/lib/portfolio/savings";
import type { FormState } from "./data";

const positive = (label: string) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).finite().positive(`${label} must be more than 0`);
const day = (s: string) => new Date(`${s}T12:00:00Z`);

const subscribeSchema = z.object({
  accountId: z.string().min(1, "Choose a broker"),
  symbol: z.string().trim().toUpperCase().min(1, "Symbol is required").max(20),
  name: z.string().trim().max(120).optional(),
  quantity: positive("Shares requested"),
  offerPrice: positive("Offer price"),
  fees: z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number().finite().min(0)),
  date: z.string().min(1, "Pick the subscription date"),
  listingDate: z.string().optional(),
});

/**
 * Subscribing takes the money out of the broker's cash and holds the requested shares at the offer
 * price until the allocation is known. The ledger row is linked to the subscription by `transferId`.
 */
export async function subscribeIpo(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = subscribeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const account = await db.brokerAccount.findFirst({ where: { id: v.accountId, userId: user.id, broker: { name: { notIn: OWN_BROKERS } } } });
  if (!account) return { error: "Unknown account" };

  const asset =
    (await db.asset.findFirst({ where: { symbol: v.symbol, exchange: "EGX", OR: [{ ownerId: null }, { ownerId: user.id }] } })) ??
    (await db.asset.create({ data: { symbol: v.symbol, name: v.name || v.symbol, type: "STOCK", riskLevel: "HIGH", exchange: "EGX", ownerId: user.id } }));

  const buy = { accountId: account.id, type: "BUY" as const, assetId: asset.id, quantity: v.quantity, price: v.offerPrice, amount: v.quantity * v.offerPrice, fees: v.fees, date: day(v.date) };
  const problem = await checkLedgerChange(user.id, { upsert: [{ id: "__ipo__", ...buy }] });
  if (problem) return { error: problem };

  await db.$transaction(async (tx) => {
    const sub = await tx.ipoSubscription.create({
      data: {
        accountId: account.id,
        assetId: asset.id,
        requestedQty: v.quantity,
        offerPrice: v.offerPrice,
        fees: v.fees,
        date: buy.date,
        listingDate: v.listingDate ? day(v.listingDate) : null,
      },
    });
    await tx.transaction.create({ data: { ...buy, transferId: sub.id, note: "IPO subscription" } });
    await tx.userAsset.upsert({
      where: { userId_assetId: { userId: user.id, assetId: asset.id } },
      update: { strategy: "IPO" },
      create: { userId: user.id, assetId: asset.id, strategy: "IPO" },
    });
  });
  revalidatePath("/", "layout");
  return { ok: `Subscribed to ${v.symbol}` };
}

const allocateSchema = z.object({
  id: z.string().min(1),
  allocated: z.coerce.number({ invalid_type_error: "Enter the shares you got" }).finite().min(0, "Shares can't be negative"),
  date: z.string().min(1, "Pick the allocation date"),
  listingDate: z.string().optional(),
});

/** Shrinks the buy to the shares actually received, which returns the rest of the money to cash. */
export async function allocateIpo(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (form.get("allocated") === "") return { error: "Enter the shares you got (0 if none)" };
  const parsed = allocateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const sub = await db.ipoSubscription.findFirst({ where: { id: v.id, account: { userId: user.id } } });
  if (!sub || sub.allocatedQty !== null) return { error: "This subscription is already settled" };
  if (v.allocated > Number(sub.requestedQty)) return { error: "You can't get more shares than you asked for" };
  const buy = await db.transaction.findFirst({ where: { transferId: sub.id, type: "BUY" } });
  if (!buy) return { error: "The subscription's buy is missing. Remove it and add it again." };

  const price = Number(sub.offerPrice);
  const fees = Number(sub.fees);
  const done = { allocatedQty: v.allocated, listingDate: v.listingDate ? day(v.listingDate) : sub.listingDate };

  if (v.allocated > 0) {
    const next = { quantity: v.allocated, amount: v.allocated * price };
    const problem = await checkLedgerChange(user.id, { upsert: [{ ...toTxInput(buy), ...next }] });
    if (problem) return { error: problem };
    await db.$transaction([db.transaction.update({ where: { id: buy.id }, data: next }), db.ipoSubscription.update({ where: { id: sub.id }, data: done })]);
  } else {
    // Nothing allocated: all the money comes back, but a subscription fee is still gone.
    await db.$transaction([
      db.transaction.delete({ where: { id: buy.id } }),
      ...(fees > 0
        ? [db.transaction.create({ data: { accountId: sub.accountId, type: "FEE", amount: fees, date: day(v.date), transferId: sub.id, note: "IPO subscription fee" } })]
        : []),
      db.ipoSubscription.update({ where: { id: sub.id }, data: done }),
    ]);
  }
  revalidatePath("/", "layout");
  return { ok: "Allocation saved" };
}

export async function removeIpo(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const sub = await db.ipoSubscription.findFirst({ where: { id: String(form.get("id")), account: { userId: user.id } } });
  if (!sub) return { error: "Subscription not found" };
  const rows = await db.transaction.findMany({ where: { transferId: sub.id }, select: { id: true } });
  const removeIds = rows.map((r) => r.id);
  const problem = await checkLedgerChange(user.id, { removeIds });
  if (problem) return { error: `Can't remove this: ${problem}` };
  await db.$transaction([db.transaction.deleteMany({ where: { id: { in: removeIds } } }), db.ipoSubscription.delete({ where: { id: sub.id } })]);
  revalidatePath("/", "layout");
  return { ok: "Removed" };
}

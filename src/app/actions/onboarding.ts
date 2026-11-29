"use server";

import type { AssetType, RiskLevel } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addOwnHolding } from "@/lib/own-savings";
import { GOLD_KARATS } from "@/lib/portfolio/gold";
import { CURRENCY_SYMBOLS } from "@/lib/portfolio/savings";

const RISK = ["LOW", "MEDIUM", "HIGH"] as const;
const TYPES = ["STOCK", "FUND", "FIXED_INCOME", "GOLD", "CASH_LIKE", "CURRENCY"] as const;
const money = z.number().finite().min(0);

const holdingSchema = z
  .object({
    assetId: z.string().optional(),
    newAsset: z
      .object({
        symbol: z.string().trim().toUpperCase().min(1).max(20),
        name: z.string().trim().min(1).max(120),
        type: z.enum(TYPES),
        riskLevel: z.enum(RISK),
      })
      .optional(),
    quantity: z.number().finite().positive("Quantity must be more than 0"),
    avgCost: z.number().finite().positive("Average cost must be more than 0"),
    currentPrice: z.number().finite().min(0).optional(),
    strategy: z.enum(["FUNDAMENTAL", "TECHNICAL", "IPO"]).optional(),
  })
  .refine((h) => h.assetId || h.newAsset, "Choose an asset for every holding");

const brokerSchema = z.object({
  brokerId: z.string().min(1),
  nickname: z.string().trim().min(1, "Every broker needs a name").max(60),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  deposited: money,
  withdrawn: money,
  cash: money.optional(),
  holdings: z.array(holdingSchema).max(100),
});

const savingSchema = z
  .object({
    kind: z.enum(["gold", "currency"]),
    symbol: z.string(),
    quantity: z.number().finite().positive("Enter how much you own"),
    price: z.number().finite().positive("Enter the price you bought at"),
    makingPerUnit: money.optional(),
    todayPrice: money.optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((s) => (s.kind === "gold" ? GOLD_KARATS.map((k) => k.symbol as string) : CURRENCY_SYMBOLS).includes(s.symbol), "Unknown karat or currency");

const onboardingSchema = z.object({
  savings: z.array(savingSchema).max(50).default([]),
  riskProfile: z.enum(RISK),
  brokers: z.array(brokerSchema).max(20),
  templateId: z.string().nullable(),
});

export type OnboardingInput = z.input<typeof onboardingSchema>;

/**
 * Creates the user's starting point in one go:
 * a broker account, deposits and withdrawals, an opening BUY per holding at its average cost,
 * today's price, an ADJUSTMENT reconciling to the real cash balance, and an allocation plan.
 */
export async function completeOnboarding(input: OnboardingInput): Promise<{ error?: string }> {
  const user = await requireUser();
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { riskProfile, brokers, templateId, savings } = parsed.data;
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");

  // Without a real cash balance, holdings can't cost more than the money put in.
  for (const b of brokers) {
    if (b.cash != null) continue; // an ADJUSTMENT reconciles to the stated (non-negative) cash
    const cost = b.holdings.reduce((s, h) => s + h.quantity * h.avgCost, 0);
    if (b.deposited - b.withdrawn - cost < -0.005)
      return { error: `${b.nickname}: holdings cost more than the net deposits. Enter the cash balance shown in the app.` };
  }

  try {
    await db.$transaction(
      async (tx) => {
        for (const b of brokers) {
          const account = await tx.brokerAccount.create({ data: { userId: user.id, brokerId: b.brokerId, nickname: b.nickname } });
          const date = new Date(`${b.startDate}T12:00:00Z`);
          if (b.deposited > 0) await tx.transaction.create({ data: { accountId: account.id, type: "DEPOSIT", amount: b.deposited, date, note: "Opening balance" } });
          if (b.withdrawn > 0) await tx.transaction.create({ data: { accountId: account.id, type: "WITHDRAWAL", amount: b.withdrawn, date, note: "Opening balance" } });

          let cost = 0;
          for (const h of b.holdings) {
            let assetId = h.assetId;
            if (!assetId && h.newAsset) {
              const existing = await tx.asset.findFirst({
                where: { symbol: h.newAsset.symbol, exchange: "EGX", OR: [{ ownerId: null }, { ownerId: user.id }] },
              });
              assetId =
                existing?.id ??
                (await tx.asset.create({ data: { ...h.newAsset, type: h.newAsset.type as AssetType, riskLevel: h.newAsset.riskLevel as RiskLevel, ownerId: user.id } })).id;
            }
            const amount = h.quantity * h.avgCost;
            cost += amount;
            await tx.transaction.create({
              data: { accountId: account.id, type: "BUY", assetId: assetId!, quantity: h.quantity, price: h.avgCost, amount, date, note: "Opening position" },
            });
            if (h.strategy) {
              await tx.userAsset.upsert({
                where: { userId_assetId: { userId: user.id, assetId: assetId! } },
                update: { strategy: h.strategy },
                create: { userId: user.id, assetId: assetId!, strategy: h.strategy },
              });
            }
            if (h.currentPrice && h.currentPrice > 0) {
              await tx.price.upsert({
                where: { assetId_date: { assetId: assetId!, date: today } },
                update: { price: h.currentPrice },
                create: { assetId: assetId!, date: today, price: h.currentPrice },
              });
            }
          }

          if (b.cash != null) {
            const implied = b.deposited - b.withdrawn - cost;
            const diff = Math.round((b.cash - implied) * 100) / 100;
            if (Math.abs(diff) >= 0.01)
              await tx.transaction.create({
                data: { accountId: account.id, type: "ADJUSTMENT", amount: diff, date, note: "Opening balance: past gains, dividends and fees" },
              });
          }
        }

        for (const s of savings) await addOwnHolding(tx, user.id, s);

        if (templateId) {
          const t = await tx.allocationTemplate.findFirst({ where: { id: templateId, OR: [{ isSystem: true }, { ownerId: user.id }] } });
          if (t) {
            await tx.allocationPlan.updateMany({ where: { userId: user.id }, data: { active: false } });
            const plan = await tx.allocationPlan.create({ data: { userId: user.id, name: t.name, active: true } });
            const buckets = t.buckets as { name: string; targetPercent: number; color: string; assetTypes: AssetType[]; strategies?: ("FUNDAMENTAL" | "TECHNICAL" | "IPO")[] }[];
            await tx.allocationBucket.createMany({
              data: buckets.map((bk, i) => ({ planId: plan.id, name: bk.name, targetPercent: bk.targetPercent, color: bk.color, assetTypes: bk.assetTypes, strategies: bk.strategies ?? [], sortOrder: i })),
            });
          }
        }

        await tx.user.update({ where: { id: user.id }, data: { riskProfile, onboardedAt: new Date() } });
      },
      { timeout: 30000 },
    );
  } catch (e) {
    console.error(e);
    return { error: "Could not save your setup. Please try again." };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function skipOnboarding() {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { onboardedAt: new Date() } });
  revalidatePath("/", "layout");
}

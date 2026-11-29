"use server";

import type { AssetType, Prisma, Strategy } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveTransfers } from "@/lib/portfolio/engine";
import { OWN_BROKERS } from "@/lib/portfolio/savings";
import { STRATEGY_LABEL } from "@/lib/portfolio/strategy";
import { checkLedgerChange, toTxInput } from "@/lib/portfolio/ledger-check";
import { DEFAULT_RISK } from "@/lib/portfolio/risk";

export type FormState = { error?: string; ok?: string } | undefined;

const num = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().finite().optional());
const ASSET_TYPES = ["STOCK", "FUND", "FIXED_INCOME", "GOLD", "CASH_LIKE", "CURRENCY"] as const;
const RISK = ["LOW", "MEDIUM", "HIGH"] as const;
const STRATEGY = ["FUNDAMENTAL", "TECHNICAL", "IPO"] as const;

function refresh() {
  revalidatePath("/", "layout");
}

/* ---------------- Broker accounts ---------------- */

export async function createAccount(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = z
    .object({ brokerId: z.string().min(1, "Choose a broker"), nickname: z.string().trim().min(1, "Give it a name").max(60), currency: z.string().default("EGP") })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.brokerAccount.create({ data: { ...parsed.data, userId: user.id } });
  refresh();
  return { ok: "Broker account added" };
}

export async function deleteAccount(form: FormData) {
  const user = await requireUser();
  await db.brokerAccount.deleteMany({ where: { id: String(form.get("id")), userId: user.id } });
  refresh();
  redirect("/accounts");
}

export async function updateAccount(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = z
    .object({
      id: z.string().min(1),
      brokerId: z.string().min(1, "Choose a broker"),
      nickname: z.string().trim().min(1, "Give it a name").max(60),
      currency: z.enum(["EGP", "USD"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...data } = parsed.data;
  if (!(await db.broker.findUnique({ where: { id: data.brokerId } }))) return { error: "Unknown broker" };
  const res = await db.brokerAccount.updateMany({ where: { id, userId: user.id }, data });
  if (res.count === 0) return { error: "Account not found" };
  refresh();
  return { ok: "Saved" };
}

/* ---------------- Assets ---------------- */

export async function createAsset(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = z
    .object({
      symbol: z.string().trim().toUpperCase().min(1, "Symbol is required").max(20),
      name: z.string().trim().min(1, "Name is required").max(120),
      type: z.enum(ASSET_TYPES),
      riskLevel: z.enum(RISK).optional(),
      exchange: z.string().trim().toUpperCase().default("EGX"),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const dupe = await db.asset.findFirst({
    where: { symbol: parsed.data.symbol, exchange: parsed.data.exchange, OR: [{ ownerId: null }, { ownerId: user.id }] },
  });
  if (dupe) return { error: `${parsed.data.symbol} already exists` };
  const riskLevel = parsed.data.riskLevel ?? DEFAULT_RISK[parsed.data.type];
  await db.asset.create({ data: { ...parsed.data, riskLevel, ownerId: user.id } });
  refresh();
  return { ok: `${parsed.data.symbol} added` };
}

/**
 * Edits an asset. The user's own assets change in place; shared (seeded) assets get per-user
 * type/risk overrides instead, so other users are unaffected.
 */
export async function updateAsset(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = z
    .object({
      id: z.string().min(1),
      symbol: z.string().trim().toUpperCase().max(20).optional(),
      name: z.string().trim().max(120).optional(),
      type: z.enum(ASSET_TYPES),
      riskLevel: z.enum(RISK),
      exchange: z.string().trim().toUpperCase().max(12).optional(),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const asset = await db.asset.findFirst({ where: { id: v.id, OR: [{ ownerId: null }, { ownerId: user.id }] } });
  if (!asset) return { error: "Asset not found" };

  if (asset.ownerId === user.id) {
    if (!v.symbol || !v.name) return { error: "Symbol and name are required" };
    const exchange = v.exchange || "EGX";
    const dupe = await db.asset.findFirst({
      where: { id: { not: asset.id }, symbol: v.symbol, exchange, OR: [{ ownerId: null }, { ownerId: user.id }] },
    });
    if (dupe) return { error: `${v.symbol} already exists on ${exchange}` };
    await db.asset.update({ where: { id: asset.id }, data: { symbol: v.symbol, name: v.name, type: v.type, riskLevel: v.riskLevel, exchange } });
  } else {
    // Store only what differs from the shared default.
    const type = v.type === asset.type ? null : v.type;
    const riskLevel = v.riskLevel === asset.riskLevel ? null : v.riskLevel;
    await db.userAsset.upsert({
      where: { userId_assetId: { userId: user.id, assetId: asset.id } },
      update: { type, riskLevel },
      create: { userId: user.id, assetId: asset.id, type, riskLevel },
    });
  }
  refresh();
  return { ok: "Saved" };
}

export async function deleteAsset(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = String(form.get("id"));
  const asset = await db.asset.findFirst({ where: { id, ownerId: user.id } });
  if (!asset) return { error: "Only assets you added can be deleted" };
  const used = await db.transaction.count({ where: { assetId: id } });
  if (used > 0) return { error: `${asset.symbol} is used in ${used} transaction${used > 1 ? "s" : ""}. Delete or change those first.` };
  await db.asset.delete({ where: { id } });
  refresh();
  redirect("/assets");
}

/** Sets (or clears, with an empty value) how this user plays a stock: fundamental or technical. */
export async function setAssetStrategy(form: FormData) {
  const user = await requireUser();
  const assetId = String(form.get("assetId") ?? "");
  const raw = String(form.get("strategy") ?? "");
  const strategy = raw ? z.enum(STRATEGY).parse(raw) : null;
  if (!assetId) return;
  await upsertStrategy(user.id, assetId, strategy);
  refresh();
}

async function upsertStrategy(userId: string, assetId: string, strategy: Strategy | null) {
  await db.userAsset.upsert({
    where: { userId_assetId: { userId, assetId } },
    update: { strategy },
    create: { userId, assetId, strategy },
  });
}

export async function setRiskProfile(form: FormData) {
  const user = await requireUser();
  const riskProfile = z.enum(RISK).parse(form.get("riskProfile"));
  await db.user.update({ where: { id: user.id }, data: { riskProfile } });
  refresh();
}

/* ---------------- Transactions ---------------- */

const txSchema = z
  .object({
    accountId: z.string().min(1, "Choose a broker account"),
    type: z.enum(["DEPOSIT", "WITHDRAWAL", "BUY", "SELL", "DIVIDEND", "FEE", "ADJUSTMENT"]),
    assetId: z.string().optional(),
    quantity: num,
    price: num,
    amount: num,
    fees: num,
    date: z.string().min(1, "Pick a date"),
    note: z.string().max(300).optional(),
    strategy: z.enum(STRATEGY).or(z.literal("")).optional(),
    /** "1" = a holding owned before tracking started (BUY only, new transactions only). */
    existing: z.literal("1").optional(),
    currentPrice: num,
    /** ADJUSTMENT only: "1" = the money counts in net deposits, so save it as a deposit/withdrawal. */
    counts: z.enum(["0", "1"]).optional(),
  })
  .superRefine((v, ctx) => {
    const trade = v.type === "BUY" || v.type === "SELL";
    if ((trade || v.type === "DIVIDEND") && !v.assetId) ctx.addIssue({ code: "custom", message: "Choose an asset" });
    if (trade) {
      if (!(v.price && v.price > 0)) ctx.addIssue({ code: "custom", message: "Price must be greater than 0" });
      if (!(v.quantity && v.quantity > 0) && !(v.amount && v.amount > 0))
        ctx.addIssue({ code: "custom", message: "Enter a quantity (or the total amount)" });
    } else if (v.type === "ADJUSTMENT") {
      if (!v.amount) ctx.addIssue({ code: "custom", message: "Enter the adjustment (use a minus sign for a decrease)" });
    } else if (!(v.amount && v.amount > 0)) ctx.addIssue({ code: "custom", message: "Amount must be greater than 0" });
  });

function toTxData(v: z.infer<typeof txSchema>) {
  const trade = v.type === "BUY" || v.type === "SELL";
  const quantity = trade ? (v.quantity && v.quantity > 0 ? v.quantity : v.amount! / v.price!) : null;
  const amount = trade ? quantity! * v.price! : v.amount!;
  const cashMove = v.type === "ADJUSTMENT" && v.counts === "1";
  return {
    accountId: v.accountId,
    type: cashMove ? (amount < 0 ? ("WITHDRAWAL" as const) : ("DEPOSIT" as const)) : v.type,
    assetId: trade || v.type === "DIVIDEND" ? v.assetId! : null,
    quantity,
    price: trade ? v.price! : null,
    amount: cashMove ? Math.abs(amount) : amount,
    fees: v.fees ?? 0,
    date: new Date(`${v.date}T12:00:00Z`),
    note: v.note || null,
  };
}

async function pendingIpoError(accountId: string, assetId: string) {
  const pending = await db.ipoSubscription.findFirst({ where: { accountId, assetId, allocatedQty: null } });
  return pending ? "This IPO is still waiting for allocation. Record it on the IPO page first." : null;
}

async function ownsAccount(userId: string, accountId: string) {
  // Physical gold is only changed from the Gold page, which keeps its cash at zero.
  return !!(await db.brokerAccount.findFirst({ where: { id: accountId, userId, broker: { name: { notIn: OWN_BROKERS } } } }));
}

const transferSchema = z.object({
  accountId: z.string().min(1, "Choose the broker to move from"),
  toAccountId: z.string().min(1, "Choose the broker to move to"),
  assetId: z.string({ required_error: "Choose an asset" }).min(1, "Choose an asset"),
  quantity: z.coerce.number().finite().positive("Quantity must be greater than 0"),
  date: z.string().min(1, "Pick a date"),
  note: z.string().max(300).optional(),
});

/** Moves units between two of the user's broker accounts as a linked out/in pair. No cash moves. */
async function saveTransfer(userId: string, form: FormData): Promise<FormState> {
  const parsed = transferSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { accountId, toAccountId, assetId, quantity, note } = parsed.data;
  if (accountId === toAccountId) return { error: "Choose two different brokers" };
  const accounts = await db.brokerAccount.findMany({ where: { userId, id: { in: [accountId, toAccountId] }, broker: { name: { notIn: OWN_BROKERS } } } });
  if (accounts.length !== 2) return { error: "Unknown account" };
  if (accounts[0].currency !== accounts[1].currency) return { error: "Both brokers must use the same currency" };

  const date = new Date(`${parsed.data.date}T12:00:00Z`);
  const transferId = randomUUID();
  const leg = { assetId, quantity, fees: 0, amount: 0, date, transferId };
  const out = { ...leg, accountId, type: "TRANSFER_OUT" as const };
  const into = { ...leg, accountId: toAccountId, type: "TRANSFER_IN" as const };
  // Same-day chains (A to B, then B to C) can't be replayed in a reliable order.
  const chained = await db.transaction.findFirst({
    where: { assetId, date, OR: [{ accountId, type: "TRANSFER_IN" }, { accountId: toAccountId, type: "TRANSFER_OUT" }] },
  });
  if (chained) return { error: "This would chain two transfers of the same asset on one day. Delete the other one and move it directly." };
  const waiting = await pendingIpoError(accountId, assetId);
  if (waiting) return { error: waiting };
  const candidates = [
    { id: "__out__", ...out },
    { id: "__in__", ...into },
  ];
  const problem = await checkLedgerChange(userId, { upsert: candidates });
  if (problem) return { error: problem };

  const rows = await db.transaction.findMany({ where: { account: { userId } } });
  const cost = resolveTransfers([...rows.map(toTxInput), ...candidates]).find((t) => t.id === "__out__")!.amount;
  await db.transaction.createMany({ data: [out, into].map((d) => ({ ...d, amount: cost, note: note || null })) });
  refresh();
  redirect(form.get("again") === "1" ? "/transactions/new?saved=1" : "/transactions");
}

export async function saveTransaction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (form.get("type") === "TRANSFER") return saveTransfer(user.id, form);
  const parsed = txSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await ownsAccount(user.id, parsed.data.accountId))) return { error: "Unknown account" };
  const data = toTxData(parsed.data);
  if (data.type === "SELL") {
    const waiting = await pendingIpoError(data.accountId, data.assetId!);
    if (waiting) return { error: waiting };
  }
  const id = form.get("id") ? String(form.get("id")) : null;
  const isExistingHolding = !id && !!parsed.data.existing && data.type === "BUY";

  // Never let a broker's cash go negative or a position go short (checked per day).
  const candidate = { id: id ?? "__new__", ...data, quantity: data.quantity, price: data.price };
  const extra = isExistingHolding
    ? [{ id: "__new_adj__", accountId: data.accountId, type: "ADJUSTMENT" as const, amount: data.amount + data.fees, fees: 0, date: data.date }]
    : [];
  const problem = await checkLedgerChange(user.id, { upsert: [candidate, ...extra] });
  if (problem) return { error: problem };

  if (id) {
    const existing = await db.transaction.findFirst({ where: { id, account: { userId: user.id } } });
    if (!existing) return { error: "Transaction not found" };
    if (existing.transferId) return { error: "Linked entries can't be edited. Delete it and add it again." };
    await db.transaction.update({ where: { id }, data });
  } else if (isExistingHolding) {
    // A holding bought before tracking started was paid for with money already counted in the
    // opening deposits, and the opening ADJUSTMENT treated that money as lost. The offsetting
    // ADJUSTMENT puts it back, so cash and net deposits stay exactly as they were.
    const cost = data.amount + data.fees;
    const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
    const currentPrice = parsed.data.currentPrice;
    await db.$transaction([
      db.transaction.create({ data: { ...data, note: data.note ?? "Existing holding" } }),
      db.transaction.create({
        data: { accountId: data.accountId, type: "ADJUSTMENT", amount: cost, date: data.date, note: "Existing holding: paid from money already counted" },
      }),
      ...(currentPrice && currentPrice > 0
        ? [
            db.price.upsert({
              where: { assetId_date: { assetId: data.assetId!, date: today } },
              update: { price: currentPrice },
              create: { assetId: data.assetId!, date: today, price: currentPrice },
            }),
          ]
        : []),
    ]);
  } else {
    await db.transaction.create({ data });
  }
  // Buying a stock can also (re)mark it as fundamental or technical.
  if (data.assetId && parsed.data.strategy !== undefined && (data.type === "BUY" || data.type === "SELL"))
    await upsertStrategy(user.id, data.assetId, parsed.data.strategy || null);
  refresh();
  redirect(form.get("again") === "1" ? "/transactions/new?saved=1" : "/transactions");
}

export async function deleteTransaction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = String(form.get("id"));
  const existing = await db.transaction.findFirst({ where: { id, account: { userId: user.id } } });
  if (!existing) return { error: "Transaction not found" };
  // e.g. deleting a deposit that later buys or withdrawals depended on.
  // Linked entries (transfer legs, physical gold pairs) go together.
  const where = existing.transferId ? { transferId: existing.transferId, account: { userId: user.id } } : { id };
  const removeIds = (await db.transaction.findMany({ where, select: { id: true } })).map((t) => t.id);
  const problem = await checkLedgerChange(user.id, { removeIds });
  if (problem) return { error: `Can't delete this: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}` };
  await db.transaction.deleteMany({ where: { id: { in: removeIds } } });
  if (existing.transferId) await db.ipoSubscription.deleteMany({ where: { id: existing.transferId } });
  refresh();
  redirect("/transactions");
}

/* ---------------- Prices ---------------- */

export async function savePrices(_: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const dateStr = String(form.get("date") || new Date().toISOString().slice(0, 10));
  const date = new Date(`${dateStr}T00:00:00Z`);
  let count = 0;
  for (const [key, value] of form.entries()) {
    if (!key.startsWith("price:")) continue;
    const price = Number(value);
    if (!value || !Number.isFinite(price) || price <= 0) continue;
    const assetId = key.slice(6);
    await db.price.upsert({
      where: { assetId_date: { assetId, date } },
      update: { price, source: "MANUAL" },
      create: { assetId, date, price, source: "MANUAL" },
    });
    count++;
  }
  refresh();
  return count ? { ok: `Saved ${count} price${count > 1 ? "s" : ""} for ${dateStr}` } : { error: "Enter at least one price" };
}

export async function deletePrice(form: FormData) {
  await requireUser();
  await db.price.delete({ where: { id: String(form.get("id")) } });
  refresh();
}

/* ---------------- Allocation plans ---------------- */

const bucketSchema = z.object({
  name: z.string().trim().min(1).max(60),
  targetPercent: z.number().min(0).max(100),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  assetTypes: z.array(z.enum(ASSET_TYPES)),
  assetIds: z.array(z.string()).default([]),
  strategies: z.array(z.enum(STRATEGY)).default([]),
});
const planSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Name your plan").max(60),
  driftThreshold: z.number().min(0.5).max(50),
  buckets: z.array(bucketSchema).min(1, "Add at least one bucket").max(10),
  saveAsTemplate: z.boolean().optional(),
});

export async function savePlan(input: z.input<typeof planSchema>): Promise<{ error?: string; id?: string }> {
  const user = await requireUser();
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  const sum = p.buckets.reduce((a, b) => a + b.targetPercent, 0);
  if (Math.abs(sum - 100) > 0.01) return { error: `Targets add up to ${sum.toFixed(2)}% — they must total 100%` };
  // A bucket with no rule can never hold anything, however it is named.
  const empty = p.buckets.find((b) => !b.assetTypes.length && !b.strategies.length && !b.assetIds.length);
  if (empty) return { error: `“${empty.name}” would always be empty. Pick an asset type for it, e.g. Gold, or assign an asset to it.` };
  // An asset type should belong to one bucket only, otherwise assignment is ambiguous.
  const seen = new Set<string>();
  for (const b of p.buckets)
    for (const t of b.assetTypes) {
      if (seen.has(t)) return { error: `Asset type ${t} is in more than one bucket` };
      seen.add(t);
    }
  const seenStrategy = new Set<string>();
  for (const b of p.buckets)
    for (const st of b.strategies) {
      if (seenStrategy.has(st)) return { error: `${STRATEGY_LABEL[st]} stocks are in more than one bucket` };
      seenStrategy.add(st);
    }

  const bucketsData = (planId: string): Prisma.AllocationBucketCreateManyInput[] =>
    p.buckets.map((b, i) => ({ planId, name: b.name, targetPercent: b.targetPercent, color: b.color, assetTypes: b.assetTypes as AssetType[], strategies: b.strategies, sortOrder: i }));

  const planId = await db.$transaction(async (tx) => {
    let id = p.id;
    if (id) {
      const own = await tx.allocationPlan.findFirst({ where: { id, userId: user.id } });
      if (!own) throw new Error("Plan not found");
      await tx.allocationPlan.update({ where: { id }, data: { name: p.name, driftThreshold: p.driftThreshold } });
      await tx.allocationBucket.deleteMany({ where: { planId: id } });
    } else {
      await tx.allocationPlan.updateMany({ where: { userId: user.id }, data: { active: false } });
      id = (await tx.allocationPlan.create({ data: { userId: user.id, name: p.name, driftThreshold: p.driftThreshold, active: true } })).id;
    }
    for (const [i, b] of bucketsData(id).entries()) {
      const created = await tx.allocationBucket.create({ data: b });
      const ids = p.buckets[i].assetIds;
      if (ids.length) await tx.bucketAssignment.createMany({ data: ids.map((assetId) => ({ bucketId: created.id, assetId })), skipDuplicates: true });
    }
    if (p.saveAsTemplate) {
      await tx.allocationTemplate.create({
        data: {
          name: p.name,
          description: "My custom template",
          ownerId: user.id,
          buckets: p.buckets.map(({ name, targetPercent, color, assetTypes, strategies }) => ({ name, targetPercent, color, assetTypes, strategies })),
        },
      });
    }
    return id;
  });
  refresh();
  return { id: planId };
}

export async function activatePlan(form: FormData) {
  const user = await requireUser();
  const id = String(form.get("id"));
  await db.$transaction([
    db.allocationPlan.updateMany({ where: { userId: user.id }, data: { active: false } }),
    db.allocationPlan.updateMany({ where: { id, userId: user.id }, data: { active: true } }),
  ]);
  refresh();
}

export async function deletePlan(form: FormData) {
  const user = await requireUser();
  await db.allocationPlan.deleteMany({ where: { id: String(form.get("id")), userId: user.id } });
  refresh();
  redirect("/allocation");
}

export async function deleteTemplate(form: FormData) {
  const user = await requireUser();
  await db.allocationTemplate.deleteMany({ where: { id: String(form.get("id")), ownerId: user.id, isSystem: false } });
  refresh();
}

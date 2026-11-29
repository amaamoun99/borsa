"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addOwnHolding, sellOwnHolding } from "@/lib/own-savings";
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

export async function buyGold(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = buySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  await db.$transaction((tx) =>
    addOwnHolding(tx, user.id, {
      kind: "gold",
      symbol: v.symbol,
      quantity: v.grams,
      price: v.pricePerGram,
      makingPerUnit: v.makingPerGram,
      todayPrice: v.todayPrice,
      date: v.date,
      note: v.note,
    }),
  );
  revalidatePath("/", "layout");
  return { ok: `Added ${v.grams} g of ${v.symbol.replace("GOLD-", "")} gold` };
}

export async function sellGold(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = sellSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const error = await sellOwnHolding(user.id, { kind: "gold", symbol: v.symbol, quantity: v.grams, price: v.pricePerGram, deductions: v.deductions, date: v.date, note: v.note });
  if (error) return { error };
  revalidatePath("/", "layout");
  return { ok: `Sold ${v.grams} g` };
}

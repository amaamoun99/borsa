"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addOwnHolding, sellOwnHolding } from "@/lib/own-savings";
import { CURRENCY_SYMBOLS } from "@/lib/portfolio/savings";
import type { FormState } from "./data";

const positive = (label: string) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).finite().positive(`${label} must be more than 0`);
const optional = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().finite().min(0).optional());

const base = {
  symbol: z.enum(CURRENCY_SYMBOLS, { errorMap: () => ({ message: "Choose the currency" }) }),
  quantity: positive("Amount"),
  rate: positive("Rate"),
  date: z.string().min(1, "Pick a date"),
  note: z.string().max(300).optional(),
};
const buySchema = z.object({ ...base, todayRate: optional });
const sellSchema = z.object(base);

export async function buyCurrency(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = buySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  await db.$transaction((tx) =>
    addOwnHolding(tx, user.id, { kind: "currency", symbol: v.symbol, quantity: v.quantity, price: v.rate, todayPrice: v.todayRate, date: v.date, note: v.note }),
  );
  revalidatePath("/", "layout");
  return { ok: `Added ${v.quantity} ${v.symbol}` };
}

export async function sellCurrency(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = sellSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const error = await sellOwnHolding(user.id, { kind: "currency", symbol: v.symbol, quantity: v.quantity, price: v.rate, date: v.date, note: v.note });
  if (error) return { error };
  revalidatePath("/", "layout");
  return { ok: `Exchanged ${v.quantity} ${v.symbol}` };
}

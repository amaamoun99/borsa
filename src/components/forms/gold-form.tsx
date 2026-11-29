"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions/data";
import { buyGold, sellGold } from "@/app/actions/gold";
import { Button, Field, Input, M, Select } from "@/components/ui";
import { fmtMoney } from "@/lib/format";
import { GOLD_KARATS, goldPurchase } from "@/lib/portfolio/gold";

export function GoldForm({ mode, currency }: { mode: "buy" | "sell"; currency: string }) {
  const buying = mode === "buy";
  const [state, action, pending] = useActionState<FormState, FormData>(buying ? buyGold : sellGold, undefined);
  const [v, setV] = useState({
    symbol: "GOLD-21K",
    grams: "",
    pricePerGram: "",
    makingPerGram: "",
    deductions: "",
    todayPrice: "",
    date: new Date().toISOString().slice(0, 10),
    note: "",
  });
  const bind = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [name]: e.target.value })),
  });
  const number = { type: "number", step: "any", min: "0", inputMode: "decimal" } as const;

  const grams = Number(v.grams) || 0;
  const price = Number(v.pricePerGram) || 0;
  const total = buying ? goldPurchase(grams, price, Number(v.makingPerGram) || 0).total : grams * price - (Number(v.deductions) || 0);

  return (
    // Keep what was typed if the server rejects it (see the transaction form).
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Karat">
          <Select {...bind("symbol")}>
            {GOLD_KARATS.map((k) => (
              <option key={k.symbol} value={k.symbol}>
                {k.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Grams">
          <Input {...number} {...bind("grams")} required />
        </Field>
        <Field label={buying ? "Price per gram when bought" : "Sale price per gram"}>
          <Input {...number} {...bind("pricePerGram")} required />
        </Field>
        {buying ? (
          <Field label="Masna3ia per gram">
            <Input {...number} {...bind("makingPerGram")} placeholder="0" />
          </Field>
        ) : (
          <Field label="Deductions (total)">
            <Input {...number} {...bind("deductions")} placeholder="0" />
          </Field>
        )}
        {buying && (
          <Field label="Price per gram today">
            <Input {...number} {...bind("todayPrice")} placeholder="Optional" />
          </Field>
        )}
        <Field label={buying ? "Date bought" : "Date sold"}>
          <Input type="date" {...bind("date")} required />
        </Field>
      </div>
      <Field label="Note (optional)">
        <Input {...bind("note")} maxLength={300} />
      </Field>
      {grams > 0 && price > 0 && (
        <p className="rounded-xl bg-surface px-3 py-2 text-sm">
          {buying ? "Total paid, with masna3ia: " : "You receive: "}
          <M className="font-semibold">{fmtMoney(total, currency)}</M>
        </p>
      )}
      {state?.ok && <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">{state.ok}</p>}
      {state?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>}
      <Button type="submit" disabled={pending} variant={buying ? "primary" : "secondary"}>
        {pending ? "Saving…" : buying ? "Add gold" : "Record sale"}
      </Button>
    </form>
  );
}

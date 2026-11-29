"use client";

import { useActionState, useState } from "react";
import { buyCurrency, sellCurrency } from "@/app/actions/currency";
import type { FormState } from "@/app/actions/data";
import { Button, Field, Input, M, Select } from "@/components/ui";
import { fmtMoney } from "@/lib/format";
import { CURRENCIES } from "@/lib/portfolio/savings";

export function CurrencyForm({ mode, currency }: { mode: "buy" | "sell"; currency: string }) {
  const buying = mode === "buy";
  const [state, action, pending] = useActionState<FormState, FormData>(buying ? buyCurrency : sellCurrency, undefined);
  const [v, setV] = useState({ symbol: "USD", quantity: "", rate: "", todayRate: "", date: new Date().toISOString().slice(0, 10), note: "" });
  const bind = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [name]: e.target.value })),
  });
  const number = { type: "number", step: "any", min: "0", inputMode: "decimal" } as const;
  const total = (Number(v.quantity) || 0) * (Number(v.rate) || 0);

  return (
    // Keep what was typed if the server rejects it (see the transaction form).
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Currency">
          <Select {...bind("symbol")}>
            {CURRENCIES.map((c) => (
              <option key={c.symbol} value={c.symbol}>
                {c.symbol} — {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Amount">
          <Input {...number} {...bind("quantity")} required />
        </Field>
        <Field label={buying ? `Rate when bought (${currency})` : `Sale rate (${currency})`}>
          <Input {...number} {...bind("rate")} required />
        </Field>
        {buying && (
          <Field label={`Rate today (${currency})`}>
            <Input {...number} {...bind("todayRate")} placeholder="Optional" />
          </Field>
        )}
        <Field label={buying ? "Date bought" : "Date sold"}>
          <Input type="date" {...bind("date")} required />
        </Field>
        <Field label="Note (optional)">
          <Input {...bind("note")} maxLength={300} />
        </Field>
      </div>
      {total > 0 && (
        <p className="rounded-xl bg-surface px-3 py-2 text-sm">
          {buying ? "Total paid: " : "You receive: "}
          <M className="font-semibold">{fmtMoney(total, currency)}</M>
        </p>
      )}
      {state?.ok && <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">{state.ok}</p>}
      {state?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>}
      <Button type="submit" disabled={pending} variant={buying ? "primary" : "secondary"}>
        {pending ? "Saving…" : buying ? "Add currency" : "Record sale"}
      </Button>
    </form>
  );
}

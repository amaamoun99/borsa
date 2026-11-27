"use client";

import { useActionState } from "react";
import { savePrices, type FormState } from "@/app/actions/data";
import { Badge, Button, Field, Input } from "@/components/ui";
import { ASSET_TYPE_LABEL, fmtDate, fmtNum } from "@/lib/format";

type Row = { id: string; symbol: string; name: string; type: string; last: number | null; lastDate: string | null };

export function PriceForm({ rows }: { rows: Row[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePrices, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="Price date" className="max-w-48">
        <Input type="date" name="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
      </Field>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{r.symbol}</span>
                <Badge>{ASSET_TYPE_LABEL[r.type]}</Badge>
              </div>
              <p className="truncate text-xs text-muted">
                {r.name}
                {r.last != null && ` · last ${fmtNum(r.last, 4)} on ${fmtDate(r.lastDate!)}`}
              </p>
            </div>
            <Input
              name={`price:${r.id}`}
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              placeholder={r.type === "FUND" || r.type === "CASH_LIKE" ? "NAV" : "Price"}
              className="sm:w-36"
              aria-label={`New price for ${r.symbol}`}
            />
          </li>
        ))}
      </ul>
      {state?.error && <p className="text-sm text-down">{state.error}</p>}
      {state?.ok && <p className="text-sm text-brand">{state.ok}</p>}
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Saving…" : "Save prices"}
      </Button>
    </form>
  );
}

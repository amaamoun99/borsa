"use client";

import { useMemo, useState } from "react";
import { Card, CardTitle, Field, Input, M } from "@/components/ui";
import { cn, fmtMoney } from "@/lib/format";
import { rebalanceDeltas, splitDeposit, type AllocationState } from "@/lib/portfolio/allocation";

export function DepositCalculator({ state, currency }: { state: AllocationState; currency: string }) {
  const [amount, setAmount] = useState("10000");
  const split = useMemo(() => splitDeposit(state, Number(amount) || 0), [state, amount]);
  const after = useMemo(() => {
    const total = state.total + (Number(amount) || 0);
    return new Map(state.buckets.map((b, i) => [b.id, total > 0 ? ((b.value + split[i].amount) / total) * 100 : 0]));
  }, [state, split, amount]);

  return (
    <Card>
      <CardTitle>I’m depositing…</CardTitle>
      <p className="-mt-2 mb-4 text-sm text-muted">See how to split new money so you move back toward your target without selling anything.</p>
      <Field label={`Amount (${currency})`} className="max-w-xs">
        <Input type="number" min={0} step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <ul className="mt-4 divide-y divide-line">
        {state.buckets.map((b, i) => (
          <li key={b.id} className="flex items-center justify-between gap-3 py-3">
            <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: b.color }} />
              <span className="truncate">{b.name}</span>
            </span>
            <span className="text-right">
              <M className={cn("block font-semibold", split[i].amount > 0.005 ? "text-brand" : "text-muted")}>{fmtMoney(split[i].amount, currency)}</M>
              <span className="text-xs text-muted">
                {b.actualPercent.toFixed(1)}% → {(after.get(b.id) ?? 0).toFixed(1)}% (target {b.targetPercent}%)
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function RebalanceTable({ state, currency }: { state: AllocationState; currency: string }) {
  const deltas = rebalanceDeltas(state);
  return (
    <Card>
      <CardTitle>Full rebalance</CardTitle>
      <p className="-mt-2 mb-4 text-sm text-muted">What it would take to land exactly on target with your current total. Broker fees aren’t included.</p>
      {state.cash > 0 && (
        <p className="mb-2 text-sm text-muted">
          Buys include investing your <M>{fmtMoney(state.cash, currency)}</M> of broker cash.
        </p>
      )}
      <ul className="divide-y divide-line">
        {state.buckets.map((b, i) => {
          const d = deltas[i].delta;
          const flat = Math.abs(d) < 1;
          return (
            <li key={b.id} className="flex items-center justify-between gap-3 py-3">
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: b.color }} />
                <span className="truncate">{b.name}</span>
              </span>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", flat ? "bg-surface text-muted" : d > 0 ? "bg-brand-soft text-brand-dark" : "bg-amber-50 text-amber-700")}>
                {flat ? "On target" : (
                  <>
                    {d > 0 ? "Buy " : "Sell "}
                    <M>{fmtMoney(Math.abs(d), currency)}</M>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

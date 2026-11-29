"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions/data";
import { allocateIpo, removeIpo, subscribeIpo } from "@/app/actions/ipo";
import { Button, Field, Input, M, Select } from "@/components/ui";
import { fmtMoney } from "@/lib/format";

const number = { type: "number", step: "any", min: "0", inputMode: "decimal" } as const;
const today = () => new Date().toISOString().slice(0, 10);

function Result({ state }: { state: FormState }) {
  if (state?.error) return <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>;
  if (state?.ok) return <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">{state.ok}</p>;
  return null;
}

export function SubscribeForm({ accounts }: { accounts: { id: string; nickname: string; currency: string; cash: number }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(subscribeIpo, undefined);
  const [v, setV] = useState({ accountId: accounts[0]?.id ?? "", symbol: "", name: "", quantity: "", offerPrice: "", fees: "", date: today(), listingDate: "" });
  const bind = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [name]: e.target.value })),
  });
  const account = accounts.find((a) => a.id === v.accountId);
  const total = (Number(v.quantity) || 0) * (Number(v.offerPrice) || 0) + (Number(v.fees) || 0);

  return (
    // Keep what was typed if the server rejects it (see the transaction form).
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Broker">
          <Select {...bind("accountId")} required>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nickname}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Symbol">
          <Input {...bind("symbol")} maxLength={20} required />
        </Field>
        <Field label="Company name (optional)" className="col-span-2">
          <Input {...bind("name")} maxLength={120} />
        </Field>
        <Field label="Shares requested">
          <Input {...number} {...bind("quantity")} required />
        </Field>
        <Field label="Offer price per share">
          <Input {...number} {...bind("offerPrice")} required />
        </Field>
        <Field label="Fees (optional)">
          <Input {...number} {...bind("fees")} />
        </Field>
        <Field label="Subscription date">
          <Input type="date" {...bind("date")} required />
        </Field>
        <Field label="Expected listing date (optional)" className="col-span-2">
          <Input type="date" {...bind("listingDate")} />
        </Field>
      </div>
      {account && (
        <p className="rounded-xl bg-surface px-3 py-2 text-sm text-muted">
          Cash in {account.nickname}: <M>{fmtMoney(account.cash, account.currency)}</M>
          {total > 0 && (
            <>
              {" "}
              · this subscription takes <M>{fmtMoney(total, account.currency)}</M>
            </>
          )}
        </p>
      )}
      <Result state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Subscribe"}
      </Button>
    </form>
  );
}

export function AllocateForm({ id, requested, listingDate }: { id: string; requested: number; listingDate: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(allocateIpo, undefined);
  const [v, setV] = useState({ allocated: "", date: today(), listingDate });
  const bind = (name: keyof typeof v) => ({ name, value: v[name], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [name]: e.target.value })) });
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="mt-3 space-y-2">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label="Shares you got">
          <Input {...number} max={requested} {...bind("allocated")} required />
        </Field>
        <Field label="Allocation date">
          <Input type="date" {...bind("date")} required />
        </Field>
        <Field label="Listing date">
          <Input type="date" {...bind("listingDate")} />
        </Field>
      </div>
      <Result state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Record allocation"}
      </Button>
    </form>
  );
}

export function RemoveIpo({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(removeIpo, undefined);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Remove this IPO and its transactions? This can't be undone.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {state?.error && <p className="mb-1 text-xs text-down">{state.error}</p>}
      <button className="min-h-9 text-xs font-medium text-down hover:underline" disabled={pending}>
        Remove
      </button>
    </form>
  );
}

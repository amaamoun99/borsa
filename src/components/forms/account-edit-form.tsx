"use client";

import { useActionState } from "react";
import { deleteAccount, updateAccount, type FormState } from "@/app/actions/data";
import { Button, Field, Input, Select } from "@/components/ui";

type Props = {
  account: { id: string; nickname: string; brokerId: string; currency: string };
  brokers: { id: string; name: string }[];
  txCount: number;
};

export function AccountEditForm({ account, brokers, txCount }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateAccount, undefined);
  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={account.id} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name">
            <Input name="nickname" defaultValue={account.nickname} required maxLength={60} />
          </Field>
          <Field label="Broker app">
            <Select name="brokerId" defaultValue={account.brokerId}>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Currency">
            <Select name="currency" defaultValue={account.currency}>
              <option value="EGP">EGP</option>
              <option value="USD">USD</option>
            </Select>
          </Field>
        </div>
        {state?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>}
        {state?.ok && <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">Saved.</p>}
        <div className="flex justify-end">
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>

      <form
        action={deleteAccount}
        className="border-t border-line pt-5"
        onSubmit={(e) => {
          const msg = txCount
            ? `Delete "${account.nickname}" and its ${txCount} transaction${txCount > 1 ? "s" : ""}? This can't be undone.`
            : `Delete "${account.nickname}"?`;
          if (!confirm(msg)) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={account.id} />
        <Button variant="danger" type="submit" className="w-full sm:w-auto">
          Delete this broker account
        </Button>
      </form>
    </div>
  );
}

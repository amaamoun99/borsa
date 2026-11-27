"use client";

import { useActionState, useEffect, useRef } from "react";
import { createAccount, type FormState } from "@/app/actions/data";
import { Button, Field, Input, Select } from "@/components/ui";

export function AccountForm({ brokers }: { brokers: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createAccount, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-4">
      <Field label="Broker">
        <Select name="brokerId" required defaultValue="">
          <option value="" disabled>
            Choose…
          </option>
          {brokers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Nickname" hint="e.g. “Thndr main” or “Telda savings”">
        <Input name="nickname" required maxLength={60} />
      </Field>
      <Field label="Currency">
        <Select name="currency" defaultValue="EGP">
          <option value="EGP">EGP</option>
          <option value="USD">USD</option>
        </Select>
      </Field>
      {state?.error && <p className="text-sm text-down">{state.error}</p>}
      {state?.ok && <p className="text-sm text-brand">{state.ok}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        Add account
      </Button>
    </form>
  );
}

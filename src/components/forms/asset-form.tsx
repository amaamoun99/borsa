"use client";

import { useActionState, useEffect, useRef } from "react";
import { createAsset, type FormState } from "@/app/actions/data";
import { Button, Field, Input, Select } from "@/components/ui";
import { ASSET_TYPE_LABEL } from "@/lib/format";

export function AssetForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createAsset, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-4">
      <Field label="Symbol / code" hint="EGX ticker, or a short code for a fund">
        <Input name="symbol" required maxLength={20} className="uppercase" />
      </Field>
      <Field label="Name">
        <Input name="name" required maxLength={120} />
      </Field>
      <Field label="Type">
        <Select name="type" defaultValue="STOCK">
          {Object.entries(ASSET_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Exchange">
        <Input name="exchange" defaultValue="EGX" maxLength={12} className="uppercase" />
      </Field>
      {state?.error && <p className="text-sm text-down">{state.error}</p>}
      {state?.ok && <p className="text-sm text-brand">{state.ok}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        Add asset
      </Button>
    </form>
  );
}

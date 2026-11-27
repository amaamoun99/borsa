"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createAsset, type FormState } from "@/app/actions/data";
import { Button, Field, Input, Select } from "@/components/ui";
import { ASSET_TYPE_LABEL } from "@/lib/format";
import { DEFAULT_RISK, RISK_LEVELS, RISK_SHORT } from "@/lib/portfolio/risk";
import type { AssetType, RiskLevel } from "@/lib/portfolio/types";

export function AssetForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createAsset, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<AssetType>("STOCK");
  const [risk, setRisk] = useState<RiskLevel>(DEFAULT_RISK.STOCK);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      setType("STOCK");
      setRisk(DEFAULT_RISK.STOCK);
    }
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
        <Select
          name="type"
          value={type}
          onChange={(e) => {
            const t = e.target.value as AssetType;
            setType(t);
            setRisk(DEFAULT_RISK[t]);
          }}
        >
          {Object.entries(ASSET_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Risk level" hint="Defaults by type: stocks high, funds and gold medium, fixed income and cash low.">
        <Select name="riskLevel" value={risk} onChange={(e) => setRisk(e.target.value as RiskLevel)}>
          {RISK_LEVELS.map((r) => (
            <option key={r} value={r}>
              {RISK_SHORT[r]}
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

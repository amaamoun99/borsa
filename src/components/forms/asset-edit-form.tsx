"use client";

import { useActionState, useState } from "react";
import { deleteAsset, updateAsset, type FormState } from "@/app/actions/data";
import { Button, Field, Input, Select } from "@/components/ui";
import { ASSET_TYPE_LABEL } from "@/lib/format";
import { DEFAULT_RISK, RISK_LEVELS, RISK_SHORT } from "@/lib/portfolio/risk";
import type { AssetType, RiskLevel } from "@/lib/portfolio/types";

type Props = {
  asset: { id: string; symbol: string; name: string; type: AssetType; riskLevel: RiskLevel; exchange: string };
  /** true = the user's own asset (all fields editable, deletable); false = shared asset (type/risk for this user only). */
  own: boolean;
  defaults?: { type: AssetType; riskLevel: RiskLevel };
};

export function AssetEditForm({ asset, own, defaults }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateAsset, undefined);
  const [delState, delAction, deleting] = useActionState<FormState, FormData>(deleteAsset, undefined);
  const [type, setType] = useState<AssetType>(asset.type);
  const [risk, setRisk] = useState<RiskLevel>(asset.riskLevel);

  return (
    <div className="space-y-6">
      {/* Cancel React's post-submit form reset: it would snap the controlled selects back. */}
      <form action={action} className="space-y-4" onReset={(e) => e.preventDefault()}>
        <input type="hidden" name="id" value={asset.id} />
        {own ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Symbol / code">
              <Input name="symbol" defaultValue={asset.symbol} required maxLength={20} className="uppercase" />
            </Field>
            <Field label="Exchange">
              <Input name="exchange" defaultValue={asset.exchange} maxLength={12} className="uppercase" />
            </Field>
            <Field label="Name" className="sm:col-span-2">
              <Input name="name" defaultValue={asset.name} required maxLength={120} />
            </Field>
          </div>
        ) : (
          <p className="rounded-xl bg-surface px-3 py-2 text-sm text-muted">
            This is a built-in asset shared by everyone. Changes to its type and risk apply to <b>your account only</b>.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" hint={!own && defaults && type !== defaults.type ? `Default: ${ASSET_TYPE_LABEL[defaults.type]}` : undefined}>
            <Select
              name="type"
              value={type}
              onChange={(e) => {
                const t = e.target.value as AssetType;
                setType(t);
                if (own) setRisk(DEFAULT_RISK[t]);
              }}
            >
              {Object.entries(ASSET_TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Risk level" hint={!own && defaults && risk !== defaults.riskLevel ? `Default: ${RISK_SHORT[defaults.riskLevel]}` : undefined}>
            <Select name="riskLevel" value={risk} onChange={(e) => setRisk(e.target.value as RiskLevel)}>
              {RISK_LEVELS.map((r) => (
                <option key={r} value={r}>
                  {RISK_SHORT[r]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {state?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>}
        {state?.ok && <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">Saved.</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {!own && defaults && (type !== defaults.type || risk !== defaults.riskLevel) && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setType(defaults.type);
                setRisk(defaults.riskLevel);
              }}
            >
              Reset to default
            </Button>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>

      {own && (
        <form
          action={delAction}
          className="space-y-2 border-t border-line pt-5"
          onSubmit={(e) => {
            if (!confirm(`Delete ${asset.symbol}? This can't be undone.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={asset.id} />
          {delState?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{delState.error}</p>}
          <Button type="submit" variant="danger" disabled={deleting} className="w-full sm:w-auto">
            {deleting ? "Deleting…" : `Delete ${asset.symbol}`}
          </Button>
          <p className="text-xs text-muted">Only possible when no transactions use it.</p>
        </form>
      )}
    </div>
  );
}

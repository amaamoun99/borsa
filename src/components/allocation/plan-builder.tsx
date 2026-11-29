"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { savePlan } from "@/app/actions/data";
import { PALETTE } from "@/components/charts";
import { Badge, Button, Card, CardTitle, Field, Input, Select } from "@/components/ui";
import { ASSET_TYPE_LABEL, cn } from "@/lib/format";
import { RISK_BADGE, RISK_SHORT } from "@/lib/portfolio/risk";
import { STRATEGIES, STRATEGY_LABEL } from "@/lib/portfolio/strategy";
import type { AssetType, RiskLevel, Strategy } from "@/lib/portfolio/types";

export type BuilderBucket = { name: string; targetPercent: number; color: string; assetTypes: AssetType[]; strategies?: Strategy[]; assetIds: string[] };
export type TemplateView = { id: string; name: string; description: string; isSystem: boolean; riskLevel: RiskLevel | null; buckets: Omit<BuilderBucket, "assetIds">[] };
type HeldAsset = { id: string; symbol: string; name: string; type: AssetType };

const TYPES: AssetType[] = ["STOCK", "FUND", "FIXED_INCOME", "GOLD", "CASH_LIKE", "CURRENCY"];

function MiniDonut({ buckets }: { buckets: { targetPercent: number; color: string }[] }) {
  let acc = 0;
  const stops = buckets.map((b) => {
    const s = `${b.color} ${acc}% ${acc + b.targetPercent}%`;
    acc += b.targetPercent;
    return s;
  });
  return (
    <div className="relative size-12 shrink-0 rounded-full" style={{ background: `conic-gradient(${stops.join(",")}, #E2E8F0 ${acc}% 100%)` }}>
      <div className="absolute inset-2.5 rounded-full bg-white" />
    </div>
  );
}

export function PlanBuilder({
  templates,
  heldAssets,
  initial,
  riskProfile,
}: {
  riskProfile?: RiskLevel | null;
  templates: TemplateView[];
  heldAssets: HeldAsset[];
  initial?: { id: string; name: string; driftThreshold: number; buckets: BuilderBucket[] };
}) {
  const router = useRouter();
  const [step, setStep] = useState<"pick" | "edit">(initial ? "edit" : "pick");
  const [name, setName] = useState(initial?.name ?? "");
  const [drift, setDrift] = useState(initial?.driftThreshold ?? 5);
  const [buckets, setBuckets] = useState<BuilderBucket[]>(initial?.buckets ?? []);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const sum = useMemo(() => buckets.reduce((a, b) => a + (Number(b.targetPercent) || 0), 0), [buckets]);
  const usedTypes = (except: number) => new Set(buckets.flatMap((b, i) => (i === except ? [] : b.assetTypes)));
  const usedStrategies = (except: number) => new Set(buckets.flatMap((b, i) => (i === except ? [] : (b.strategies ?? []))));

  const pickTemplate = (t: TemplateView | null) => {
    if (t) {
      setName(t.name);
      setBuckets(t.buckets.map((b) => ({ ...b, strategies: b.strategies ?? [], assetIds: [] })));
    } else {
      setName("My plan");
      setBuckets([
        { name: "Stocks", targetPercent: 50, color: PALETTE[0], assetTypes: ["STOCK"], assetIds: [] },
        { name: "Funds", targetPercent: 50, color: PALETTE[1], assetTypes: ["FUND"], assetIds: [] },
      ]);
    }
    setStep("edit");
  };

  const update = (i: number, patch: Partial<BuilderBucket>) => setBuckets((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const remove = (i: number) => setBuckets((bs) => bs.filter((_, j) => j !== i));
  const add = () => setBuckets((bs) => [...bs, { name: `Bucket ${bs.length + 1}`, targetPercent: Math.max(0, 100 - sum), color: PALETTE[bs.length % PALETTE.length], assetTypes: [], assetIds: [] }]);
  const assetBucket = (assetId: string) => buckets.findIndex((b) => b.assetIds.includes(assetId));
  const setAssetBucket = (assetId: string, idx: number) =>
    setBuckets((bs) => bs.map((b, j) => ({ ...b, assetIds: j === idx ? [...new Set([...b.assetIds, assetId])] : b.assetIds.filter((a) => a !== assetId) })));

  const submit = () => {
    setError(null);
    start(async () => {
      const res = await savePlan({
        id: initial?.id,
        name,
        driftThreshold: Number(drift),
        buckets: buckets.map((b) => ({ ...b, targetPercent: Number(b.targetPercent) })),
        saveAsTemplate,
      });
      if (res.error) setError(res.error);
      else router.push("/allocation");
    });
  };

  if (step === "pick") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <button onClick={() => pickTemplate(null)} className="flex min-h-28 items-center gap-4 rounded-2xl border-2 border-dashed border-line p-4 text-left hover:border-brand hover:bg-brand-soft/30">
            <div className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-soft text-2xl text-brand">+</div>
            <div>
              <p className="font-semibold">Create your own</p>
              <p className="text-sm text-muted">Start from scratch with your own buckets and %s.</p>
            </div>
          </button>
          {templates.map((t) => (
            <button key={t.id} onClick={() => pickTemplate(t)} className="flex min-h-28 items-center gap-4 rounded-2xl border border-line p-4 text-left hover:border-brand hover:bg-brand-soft/30">
              <MiniDonut buckets={t.buckets} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{t.name}</span>
                  {!t.isSystem && <Badge className="bg-brand-soft text-brand-dark">Mine</Badge>}
                  {t.riskLevel && <Badge className={RISK_BADGE[t.riskLevel]}>{RISK_SHORT[t.riskLevel]} risk</Badge>}
                  {t.riskLevel && t.riskLevel === riskProfile && <Badge className="bg-ink text-white">Fits your profile</Badge>}
                </div>
                <p className="text-sm text-muted">{t.description}</p>
                <p className="mt-1 truncate text-xs text-muted">{t.buckets.map((b) => `${b.name} ${b.targetPercent}%`).join(" · ")}</p>
              </div>
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">
          Templates are common, generic allocation models for learning and convenience. They aren’t investment advice. Pick what fits your own goals and risk.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Plan name">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </Field>
            <Field label="Drift alert (± percentage points)">
              <Input type="number" min={0.5} max={50} step={0.5} value={drift} onChange={(e) => setDrift(Number(e.target.value))} />
            </Field>
          </div>
        </Card>

        {buckets.map((b, i) => {
          const taken = usedTypes(i);
          return (
            <Card key={i}>
              <div className="flex flex-wrap items-end gap-3">
                <input type="color" value={b.color} onChange={(e) => update(i, { color: e.target.value })} className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-line bg-white p-1" aria-label="Bucket colour" />
                <Field label="Bucket name" className="min-w-40 flex-1">
                  <Input value={b.name} onChange={(e) => update(i, { name: e.target.value })} maxLength={60} />
                </Field>
                <Field label="Target %" className="w-28">
                  <Input type="number" min={0} max={100} step={0.5} value={b.targetPercent} onChange={(e) => update(i, { targetPercent: e.target.value === "" ? 0 : Number(e.target.value) })} />
                </Field>
                <Button variant="ghost" type="button" onClick={() => remove(i)} disabled={buckets.length === 1} aria-label="Remove bucket">
                  Remove
                </Button>
              </div>
              <p className="mt-4 mb-2 text-xs font-medium text-muted">Includes asset types</p>
              <div className="flex flex-wrap gap-2">
                {TYPES.map((t) => {
                  const on = b.assetTypes.includes(t);
                  const disabled = !on && taken.has(t);
                  return (
                    <button
                      type="button"
                      key={t}
                      disabled={disabled}
                      onClick={() => update(i, { assetTypes: on ? b.assetTypes.filter((x) => x !== t) : [...b.assetTypes, t] })}
                      className={cn(
                        "min-h-10 rounded-full border px-3 text-sm",
                        on ? "border-brand bg-brand-soft text-brand-dark" : "border-line text-muted",
                        disabled && "cursor-not-allowed opacity-40",
                      )}
                    >
                      {ASSET_TYPE_LABEL[t]}
                    </button>
                  );
                })}
              </div>
              <p className="mt-4 mb-2 text-xs font-medium text-muted">Also includes stocks marked as</p>
              <div className="flex flex-wrap gap-2">
                {STRATEGIES.map((st) => {
                  const list = b.strategies ?? [];
                  const on = list.includes(st);
                  const disabled = !on && usedStrategies(i).has(st);
                  return (
                    <button
                      type="button"
                      key={st}
                      disabled={disabled}
                      onClick={() => update(i, { strategies: on ? list.filter((x) => x !== st) : [...list, st] })}
                      className={cn(
                        "min-h-10 rounded-full border px-3 text-sm",
                        on ? (st === "FUNDAMENTAL" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-orange-400 bg-orange-50 text-orange-700") : "border-line text-muted",
                        disabled && "cursor-not-allowed opacity-40",
                      )}
                    >
                      {STRATEGY_LABEL[st]} stocks
                    </button>
                  );
                })}
              </div>
            </Card>
          );
        })}
        <p className="text-xs text-muted">
          Stocks you’ve marked Fundamental or Technical go to the bucket with that tag. Unmarked stocks follow the “Stock” type. Mark stocks on the Holdings page.
        </p>
        <Button variant="secondary" type="button" onClick={add} className="w-full" disabled={buckets.length >= 10}>
          + Add bucket
        </Button>

        {heldAssets.length > 0 && (
          <Card>
            <CardTitle>Asset overrides (optional)</CardTitle>
            <p className="-mt-2 mb-3 text-xs text-muted">By default each asset goes to the bucket that holds its type. Override single assets here, e.g. put a gold fund under “Funds”.</p>
            <ul className="divide-y divide-line">
              {heldAssets.map((a) => (
                <li key={a.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <span className="font-medium">{a.symbol}</span>
                    <span className="ml-2 text-xs text-muted">{ASSET_TYPE_LABEL[a.type]}</span>
                  </div>
                  <Select value={assetBucket(a.id)} onChange={(e) => setAssetBucket(a.id, Number(e.target.value))} className="sm:w-56">
                    <option value={-1}>Auto (by type)</option>
                    {buckets.map((b, i) => (
                      <option key={i} value={i}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <div className="lg:sticky lg:top-24 lg:h-fit">
        <Card>
          <CardTitle>Summary</CardTitle>
          <div className="mb-4 flex items-center gap-4">
            <MiniDonut buckets={buckets.map((b) => ({ targetPercent: Number(b.targetPercent) || 0, color: b.color }))} />
            <div>
              <p className={cn("text-2xl font-semibold tabular-nums", Math.abs(sum - 100) < 0.01 ? "text-brand" : "text-down")}>{sum.toFixed(1)}%</p>
              <p className="text-xs text-muted">{Math.abs(sum - 100) < 0.01 ? "Targets add up to 100%" : `${(100 - sum).toFixed(1)}% left to assign`}</p>
            </div>
          </div>
          <ul className="mb-4 space-y-1.5 text-sm">
            {buckets.map((b, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: b.color }} />
                <span className="flex-1 truncate">{b.name}</span>
                <span className="tabular-nums">{Number(b.targetPercent) || 0}%</span>
              </li>
            ))}
          </ul>
          {!initial && (
            <label className="mb-4 flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={saveAsTemplate} onChange={(e) => setSaveAsTemplate(e.target.checked)} className="size-4 accent-brand" />
              Also save as my template
            </label>
          )}
          {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{error}</p>}
          <div className="flex flex-col gap-2">
            <Button onClick={submit} disabled={pending || Math.abs(sum - 100) > 0.01}>
              {pending ? "Saving…" : initial ? "Save plan" : "Create plan"}
            </Button>
            {!initial && (
              <Button variant="ghost" type="button" onClick={() => setStep("pick")}>
                ← Back to templates
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

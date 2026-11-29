"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { completeOnboarding } from "@/app/actions/onboarding";
import type { TemplateView } from "@/components/allocation/plan-builder";
import { Badge, Button, Card, Field, Input, Select } from "@/components/ui";
import { ASSET_TYPE_LABEL, cn, fmtMoney, fmtNum } from "@/lib/format";
import { DEFAULT_RISK, RISK_BADGE, RISK_LEVELS, RISK_PROFILE_COPY, RISK_SHORT } from "@/lib/portfolio/risk";
import { StrategyToggle } from "@/components/strategy-select";
import { GOLD_KARATS } from "@/lib/portfolio/gold";
import { CURRENCIES, type OwnKind } from "@/lib/portfolio/savings";
import type { AssetType, RiskLevel, Strategy } from "@/lib/portfolio/types";

type Broker = { id: string; name: string; color: string };
type Asset = { id: string; symbol: string; name: string; type: AssetType; riskLevel: RiskLevel };
type NewAsset = { symbol: string; name: string; type: AssetType; riskLevel: RiskLevel };
type HoldingDraft = { key: string; assetId: string; newAsset?: NewAsset; quantity: string; avgCost: string; currentPrice: string; strategy?: Strategy | null };
type BrokerDraft = { brokerId: string; nickname: string; startDate: string; deposited: string; withdrawn: string; cash: string; holdings: HoldingDraft[] };
type SavingDraft = { key: string; kind: OwnKind; symbol: string; quantity: string; price: string; making: string; today: string; date: string };
type Draft = { step: number; risk: RiskLevel | null; brokers: BrokerDraft[]; templateId: string | null; savings?: SavingDraft[] };

const STEPS = ["Risk", "Brokers", "Money in & out", "Holdings", "Gold & currency", "Split", "Review"];
const DRAFT_KEY = "borsa:onboarding-draft";
const n = (s: string) => (s.trim() === "" ? 0 : Number(s));
const uid = () => Math.random().toString(36).slice(2, 10);
const firstOfYear = `${new Date().getFullYear()}-01-01`;

function emptyDraft(risk: RiskLevel | null): Draft {
  return { step: 0, risk, brokers: [], templateId: null };
}

export function OnboardingWizard({
  firstName,
  initialRisk,
  returning,
  brokers,
  assets,
  templates,
}: {
  firstName: string | null;
  initialRisk: RiskLevel | null;
  returning: boolean;
  brokers: Broker[];
  assets: Asset[];
  templates: TemplateView[];
}) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(() => emptyDraft(initialRisk));
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Restore / persist the draft so a refresh doesn't lose what the user typed.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) setD(JSON.parse(raw));
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {}
  }, [d, loaded]);

  // Drafts saved before this step existed have no savings list.
  const savings = d.savings ?? [];
  const setSavings = (next: SavingDraft[]) => setD((x) => ({ ...x, savings: next }));
  const addSaving = (kind: OwnKind) =>
    setSavings([...savings, { key: uid(), kind, symbol: kind === "gold" ? "GOLD-21K" : "USD", quantity: "", price: "", making: "", today: "", date: firstOfYear }]);
  const savingCost = (s: SavingDraft) => n(s.quantity) * (n(s.price) + (s.kind === "gold" ? n(s.making) : 0));
  const savingValue = (s: SavingDraft) => n(s.quantity) * (n(s.today) || n(s.price));

  const assetById = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);
  const brokerById = useMemo(() => new Map(brokers.map((b) => [b.id, b])), [brokers]);
  const setStep = (step: number) => {
    setError(null);
    setD((x) => ({ ...x, step }));
  };
  // Jump to the top after each step renders (a smooth scroll gets cut off by the layout change).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [d.step]);
  const updateBroker = (i: number, patch: Partial<BrokerDraft>) => setD((x) => ({ ...x, brokers: x.brokers.map((b, j) => (j === i ? { ...b, ...patch } : b)) }));
  const updateHolding = (bi: number, hi: number, patch: Partial<HoldingDraft>) =>
    setD((x) => ({ ...x, brokers: x.brokers.map((b, j) => (j === bi ? { ...b, holdings: b.holdings.map((h, k) => (k === hi ? { ...h, ...patch } : h)) } : b)) }));

  const toggleBroker = (brokerId: string) =>
    setD((x) => {
      const has = x.brokers.some((b) => b.brokerId === brokerId);
      if (has) return { ...x, brokers: x.brokers.filter((b) => b.brokerId !== brokerId) };
      const name = brokerById.get(brokerId)?.name ?? "Broker";
      return { ...x, brokers: [...x.brokers, { brokerId, nickname: name, startDate: firstOfYear, deposited: "", withdrawn: "", cash: "", holdings: [] }] };
    });

  const brokerTotals = (b: BrokerDraft) => {
    const cost = b.holdings.reduce((s, h) => s + n(h.quantity) * n(h.avgCost), 0);
    const value = b.holdings.reduce((s, h) => s + n(h.quantity) * (n(h.currentPrice) || n(h.avgCost)), 0);
    const net = n(b.deposited) - n(b.withdrawn);
    const cash = b.cash.trim() === "" ? net - cost : n(b.cash);
    return { cost, value, net, cash, total: value + cash };
  };

  const validate = (step: number): string | null => {
    if (step === 0 && !d.risk) return "Pick the risk level that fits you best.";
    if (step === 1 && d.brokers.length === 0) return "Choose at least one broker. You can also skip setup from the top bar.";
    if (step === 1 && d.brokers.some((b) => !b.nickname.trim())) return "Give every broker a name.";
    if (step === 2) for (const b of d.brokers) if (n(b.deposited) < 0 || n(b.withdrawn) < 0 || n(b.cash) < 0) return "Amounts can’t be negative.";
    if (step === 3)
      for (const b of d.brokers)
        for (const h of b.holdings) {
          if (!h.assetId && !h.newAsset) return `Choose an asset for every holding in ${b.nickname}.`;
          if (!(n(h.quantity) > 0) || !(n(h.avgCost) > 0)) return `Fill quantity and average cost for every holding in ${b.nickname}.`;
        }
    if (step === 4 && savings.some((s) => !(n(s.quantity) > 0) || !(n(s.price) > 0))) return "Fill the amount and the price bought for every line, or remove it.";
    return null;
  };
  const next = () => {
    const err = validate(d.step);
    if (err) return setError(err);
    setStep(d.step + 1);
  };

  const finish = () => {
    setError(null);
    const negative = d.brokers.find((b) => brokerTotals(b).cash < -0.005);
    if (negative)
      return setError(`${negative.nickname}: your holdings cost more than you deposited. Go back to “Money in & out” and enter the cash balance the app shows (or check the amounts).`);
    start(async () => {
      let res: { error?: string };
      try {
        res = await completeOnboarding({
        riskProfile: d.risk!,
        templateId: d.templateId,
        savings: savings.map((s) => ({
          kind: s.kind,
          symbol: s.symbol,
          quantity: n(s.quantity),
          price: n(s.price),
          makingPerUnit: s.kind === "gold" ? n(s.making) : undefined,
          todayPrice: s.today.trim() === "" ? undefined : n(s.today),
          date: s.date || firstOfYear,
        })),
        brokers: d.brokers.map((b) => ({
          brokerId: b.brokerId,
          nickname: b.nickname,
          startDate: b.startDate || firstOfYear,
          deposited: n(b.deposited),
          withdrawn: n(b.withdrawn),
          cash: b.cash.trim() === "" ? undefined : n(b.cash),
          holdings: b.holdings.map((h) => ({
            assetId: h.assetId || undefined,
            newAsset: h.assetId ? undefined : h.newAsset,
            quantity: n(h.quantity),
            avgCost: n(h.avgCost),
            currentPrice: h.currentPrice.trim() === "" ? undefined : n(h.currentPrice),
            strategy: h.strategy ?? undefined,
          })),
        })),
        });
      } catch {
        // The request itself failed: usually the app was updated while this page was open
        // (the old save action no longer exists), or the connection dropped. The draft is kept.
        return setError("We couldn’t reach the server — the app may have been updated while this page was open. Reload the page and press Finish again; your answers are saved.");
      }
      if (res.error) return setError(res.error);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      router.push("/");
      router.refresh();
    });
  };

  const brokerSum = d.brokers.reduce(
    (s, b) => {
      const t = brokerTotals(b);
      return { net: s.net + t.net, total: s.total + t.total, holdings: s.holdings + b.holdings.length };
    },
    { net: 0, total: 0, holdings: 0 },
  );
  const grand = {
    net: savings.reduce((a, s) => a + savingCost(s), brokerSum.net),
    total: savings.reduce((a, s) => a + savingValue(s), brokerSum.total),
  };

  return (
    <div>
      {/* Progress */}
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted">
          <span>
            Step {d.step + 1} of {STEPS.length}
          </span>
          <span>{STEPS[d.step]}</span>
        </div>
        <div className="flex gap-1.5">
          {STEPS.map((s, i) => (
            <button
              key={s}
              type="button"
              aria-label={`Go to ${s}`}
              disabled={i > d.step}
              onClick={() => setStep(i)}
              className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= d.step ? "bg-brand" : "bg-line")}
            />
          ))}
        </div>
      </div>

      {/* Step 0 — risk */}
      {d.step === 0 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">
            {returning ? "Add more to your portfolio" : `Welcome${firstName ? `, ${firstName}` : ""}! Let’s set up your portfolio.`}
          </h1>
          <p className="mt-2 text-muted">
            A few quick steps: your brokers, the money you put in, what you hold today, and how you want to split it. Takes about 5 minutes. Your progress is saved on this device as you go.
          </p>
          <h2 className="mt-8 mb-3 font-semibold">How much risk are you comfortable with?</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {RISK_LEVELS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setD((x) => ({ ...x, risk: r }))}
                className={cn(
                  "rounded-2xl border-2 bg-white p-4 text-left transition-colors",
                  d.risk === r ? "border-brand bg-brand-soft/40" : "border-line hover:border-brand/50",
                )}
                aria-pressed={d.risk === r}
              >
                <Badge className={RISK_BADGE[r]}>{RISK_SHORT[r]} risk</Badge>
                <p className="mt-3 text-sm text-ink">{RISK_PROFILE_COPY[r].body}</p>
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">
            We use this to highlight split templates and compare it with your actual risk mix. Stocks count as high risk, funds as medium, and fixed income and cash as low. You can change any asset’s level.
          </p>
        </section>
      )}

      {/* Step 1 — brokers */}
      {d.step === 1 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Which apps do you invest with?</h1>
          <p className="mt-2 text-muted">Pick every broker. You can rename each one, e.g. “Thndr — retirement”.</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {brokers.map((b) => {
              const on = d.brokers.some((x) => x.brokerId === b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => toggleBroker(b.id)}
                  aria-pressed={on}
                  className={cn("flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 bg-white p-3", on ? "border-brand bg-brand-soft/40" : "border-line")}
                >
                  <span className="grid size-10 place-items-center rounded-xl text-sm font-bold text-white" style={{ background: b.color }}>
                    {b.name.slice(0, 1)}
                  </span>
                  <span className="text-sm font-medium">{b.name}</span>
                </button>
              );
            })}
          </div>
          {d.brokers.length > 0 && (
            <Card className="mt-6 space-y-4">
              {d.brokers.map((b, i) => (
                <div key={b.brokerId} className="grid gap-3 sm:grid-cols-2">
                  <Field label={`${brokerById.get(b.brokerId)?.name} — name`}>
                    <Input value={b.nickname} onChange={(e) => updateBroker(i, { nickname: e.target.value })} maxLength={60} />
                  </Field>
                  <Field label="Started investing here around">
                    <Input type="date" value={b.startDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => updateBroker(i, { startDate: e.target.value })} />
                  </Field>
                </div>
              ))}
              <p className="text-xs text-muted">The start date anchors your history chart and annualised return. A rough date is fine.</p>
            </Card>
          )}
        </section>
      )}

      {/* Step 2 — money in/out */}
      {d.step === 2 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">How much money have you put in?</h1>
          <p className="mt-2 text-muted">Totals so far for each broker. Look for “deposits” or “transfers” in the app’s history.</p>
          <div className="mt-6 space-y-4">
            {d.brokers.map((b, i) => {
              const t = brokerTotals(b);
              return (
                <Card key={b.brokerId}>
                  <p className="mb-4 font-semibold">{b.nickname}</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Total deposited">
                      <Input type="number" inputMode="decimal" min={0} step="any" value={b.deposited} onChange={(e) => updateBroker(i, { deposited: e.target.value })} placeholder="0" />
                    </Field>
                    <Field label="Total withdrawn">
                      <Input type="number" inputMode="decimal" min={0} step="any" value={b.withdrawn} onChange={(e) => updateBroker(i, { withdrawn: e.target.value })} placeholder="0" />
                    </Field>
                    <Field label="Cash in the app now (optional)">
                      <Input type="number" inputMode="decimal" min={0} step="any" value={b.cash} onChange={(e) => updateBroker(i, { cash: e.target.value })} placeholder="Uninvested balance" />
                    </Field>
                  </div>
                  <p className="mt-3 text-sm">
                    Net deposits: <span className="font-semibold tabular-nums">{fmtMoney(t.net)}</span>
                  </p>
                </Card>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-muted">
            Entering your cash balance lets us account for gains, dividends and fees from before you started tracking, so your totals match the app.
          </p>
        </section>
      )}

      {/* Step 3 — holdings */}
      {d.step === 3 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">What do you hold today?</h1>
          <p className="mt-2 text-muted">
            Add each stock, fund, T-bill or certificate with the quantity and average cost your app shows. Add today’s price or NAV if you have it.
          </p>
          <div className="mt-6 space-y-4">
            {d.brokers.map((b, bi) => (
              <Card key={b.brokerId}>
                <p className="mb-3 font-semibold">{b.nickname}</p>
                {b.holdings.length === 0 && <p className="mb-3 text-sm text-muted">No holdings yet. Fine if this account is only cash.</p>}
                <div className="space-y-3">
                  {b.holdings.map((h, hi) => (
                    <HoldingRow
                      key={h.key}
                      h={h}
                      assets={assets}
                      asset={h.assetId ? assetById.get(h.assetId) : undefined}
                      onChange={(patch) => updateHolding(bi, hi, patch)}
                      onRemove={() => updateBroker(bi, { holdings: b.holdings.filter((_, k) => k !== hi) })}
                    />
                  ))}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-3 w-full sm:w-auto"
                  onClick={() => updateBroker(bi, { holdings: [...b.holdings, { key: uid(), assetId: "", quantity: "", avgCost: "", currentPrice: "" }] })}
                >
                  + Add holding
                </Button>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Step 4 — gold and currency kept yourself */}
      {d.step === 4 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Do you keep gold or foreign currency?</h1>
          <p className="mt-2 text-muted">Gold you hold physically, and dollars or other currency you’ve saved. Skip this if you have none. Gold funds at a broker belong under that broker’s holdings.</p>
          <div className="mt-6 space-y-3">
            {savings.map((s, i) => (
              <SavingRow key={s.key} s={s} onChange={(patch) => setSavings(savings.map((x, k) => (k === i ? { ...x, ...patch } : x)))} onRemove={() => setSavings(savings.filter((_, k) => k !== i))} />
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="secondary" onClick={() => addSaving("gold")}>
              + Physical gold
            </Button>
            <Button type="button" variant="secondary" onClick={() => addSaving("currency")}>
              + Foreign currency
            </Button>
          </div>
        </section>
      )}

      {/* Step 5 — split */}
      {d.step === 5 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">How do you want to split your portfolio?</h1>
          <p className="mt-2 text-muted">
            Pick a target and we’ll track the drift and show you where new money should go. Templates marked for your profile are a starting point, not a recommendation.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {[...templates]
              .sort((a, b) => Number(b.riskLevel === d.risk) - Number(a.riskLevel === d.risk))
              .map((t) => {
                const on = d.templateId === t.id;
                const match = t.riskLevel && t.riskLevel === d.risk;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setD((x) => ({ ...x, templateId: on ? null : t.id }))}
                    aria-pressed={on}
                    className={cn("rounded-2xl border-2 bg-white p-4 text-left", on ? "border-brand bg-brand-soft/40" : "border-line hover:border-brand/50")}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{t.name}</span>
                      {t.riskLevel && <Badge className={RISK_BADGE[t.riskLevel]}>{RISK_SHORT[t.riskLevel]} risk</Badge>}
                      {match && <Badge className="bg-ink text-white">Fits your profile</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-muted">{t.description}</p>
                    <div className="mt-3 flex h-2 overflow-hidden rounded-full">
                      {t.buckets.map((bk) => (
                        <div key={bk.name} style={{ width: `${bk.targetPercent}%`, background: bk.color }} />
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-muted">{t.buckets.map((bk) => `${bk.name} ${bk.targetPercent}%`).join(" · ")}</p>
                  </button>
                );
              })}
          </div>
          <p className="mt-4 text-xs text-muted">Tap a selected template again to unselect it. You can skip this and create a custom plan later under Allocation.</p>
        </section>
      )}

      {/* Step 6 — review */}
      {d.step === 6 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Looks right?</h1>
          <p className="mt-2 text-muted">This is what we’ll create. You can edit anything later.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <Card>
              <p className="text-xs text-muted">Net deposits</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{fmtMoney(grand.net)}</p>
            </Card>
            <Card>
              <p className="text-xs text-muted">Current value (approx.)</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{fmtMoney(grand.total)}</p>
            </Card>
            <Card>
              <p className="text-xs text-muted">Risk profile · Split</p>
              <p className="mt-1 text-xl font-semibold">{d.risk ? RISK_SHORT[d.risk] : "—"}</p>
              <p className="text-xs text-muted">{templates.find((t) => t.id === d.templateId)?.name ?? "No target yet"}</p>
            </Card>
          </div>
          <div className="mt-4 space-y-3">
            {savings.length > 0 && (
              <Card>
                <p className="font-semibold">Gold & currency</p>
                <ul className="mt-3 divide-y divide-line text-sm">
                  {savings.map((s) => (
                    <li key={s.key} className="flex justify-between gap-2 py-1.5">
                      <span>
                        <span className="font-medium">{s.symbol.replace("GOLD-", "Gold ")}</span> <span className="text-muted">× {fmtNum(n(s.quantity))}</span>
                      </span>
                      <span className="tabular-nums">{fmtMoney(savingValue(s))}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {d.brokers.map((b) => {
              const t = brokerTotals(b);
              return (
                <Card key={b.brokerId}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold">{b.nickname}</p>
                    <p className="text-sm font-semibold tabular-nums">{fmtMoney(t.total)}</p>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    Net deposits {fmtMoney(t.net)} · Cash {fmtMoney(t.cash)} · {b.holdings.length} holding{b.holdings.length === 1 ? "" : "s"}
                  </p>
                  {t.cash < 0 && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      Your holdings cost more than you deposited here. Enter the cash balance in “Money in &amp; out” so the totals match your app.
                    </p>
                  )}
                  {b.holdings.length > 0 && (
                    <ul className="mt-3 divide-y divide-line text-sm">
                      {b.holdings.map((h) => {
                        const a = h.assetId ? assetById.get(h.assetId) : h.newAsset;
                        return (
                          <li key={h.key} className="flex justify-between gap-2 py-1.5">
                            <span>
                              <span className="font-medium">{a?.symbol}</span> <span className="text-muted">× {fmtNum(n(h.quantity))}</span>
                            </span>
                            <span className="tabular-nums">{fmtMoney(n(h.quantity) * (n(h.currentPrice) || n(h.avgCost)))}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {error && <p className="mt-6 rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{error}</p>}

      <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {d.step > 0 ? (
          <Button variant="ghost" type="button" onClick={() => setStep(d.step - 1)}>
            ← Back
          </Button>
        ) : (
          <span />
        )}
        {d.step < STEPS.length - 1 ? (
          <Button type="button" onClick={next} className="sm:min-w-40">
            {(d.step === 5 && !d.templateId) || (d.step === 4 && savings.length === 0) ? "Skip for now" : "Continue"}
          </Button>
        ) : (
          <Button type="button" onClick={finish} disabled={pending} className="sm:min-w-40">
            {pending ? "Setting up…" : "Finish setup"}
          </Button>
        )}
      </div>
    </div>
  );
}

function SavingRow({ s, onChange, onRemove }: { s: SavingDraft; onChange: (p: Partial<SavingDraft>) => void; onRemove: () => void }) {
  const gold = s.kind === "gold";
  const number = { type: "number", inputMode: "decimal", min: 0, step: "any" } as const;
  return (
    <Card>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label={gold ? "Karat" : "Currency"}>
          <Select value={s.symbol} onChange={(e) => onChange({ symbol: e.target.value })}>
            {(gold ? GOLD_KARATS : CURRENCIES).map((o) => (
              <option key={o.symbol} value={o.symbol}>
                {gold ? o.name : `${o.symbol} — ${o.name}`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={gold ? "Grams" : "Amount"}>
          <Input {...number} value={s.quantity} onChange={(e) => onChange({ quantity: e.target.value })} />
        </Field>
        <Field label={gold ? "Price per gram when bought" : "Rate when bought"}>
          <Input {...number} value={s.price} onChange={(e) => onChange({ price: e.target.value })} />
        </Field>
        {gold && (
          <Field label="Masna3ia per gram">
            <Input {...number} value={s.making} onChange={(e) => onChange({ making: e.target.value })} placeholder="0" />
          </Field>
        )}
        <Field label={gold ? "Price per gram today" : "Rate today"}>
          <Input {...number} value={s.today} onChange={(e) => onChange({ today: e.target.value })} placeholder="optional" />
        </Field>
        <Field label="Bought around">
          <Input type="date" value={s.date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => onChange({ date: e.target.value })} />
        </Field>
      </div>
      <button type="button" onClick={onRemove} className="mt-2 min-h-9 px-2 text-xs font-medium text-down hover:underline">
        Remove
      </button>
    </Card>
  );
}

function HoldingRow({
  h,
  assets,
  asset,
  onChange,
  onRemove,
}: {
  h: HoldingDraft;
  assets: Asset[];
  asset?: Asset;
  onChange: (p: Partial<HoldingDraft>) => void;
  onRemove: () => void;
}) {
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState(!!h.newAsset);
  const filtered = assets.filter((a) => !query || `${a.symbol} ${a.name}`.toLowerCase().includes(query.toLowerCase()));
  const risk = asset?.riskLevel ?? h.newAsset?.riskLevel;

  return (
    <div className="rounded-xl border border-line p-3">
      {!custom ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="Search e.g. COMI, Meya, T-bills…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search assets" />
          <Select value={h.assetId} onChange={(e) => onChange({ assetId: e.target.value, newAsset: undefined })} aria-label="Asset">
            <option value="" disabled>
              Choose asset…
            </option>
            {filtered.map((a) => (
              <option key={a.id} value={a.id}>
                {a.symbol} — {a.name}
              </option>
            ))}
          </Select>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-4">
          <Input placeholder="Symbol" value={h.newAsset?.symbol ?? ""} onChange={(e) => onChange({ assetId: "", newAsset: { ...(h.newAsset ?? { name: "", type: "STOCK", riskLevel: "HIGH" }), symbol: e.target.value } })} aria-label="Symbol" />
          <Input placeholder="Name" className="sm:col-span-1" value={h.newAsset?.name ?? ""} onChange={(e) => onChange({ assetId: "", newAsset: { ...(h.newAsset ?? { symbol: "", type: "STOCK", riskLevel: "HIGH" }), name: e.target.value } })} aria-label="Name" />
          <Select
            value={h.newAsset?.type ?? "STOCK"}
            onChange={(e) => {
              const type = e.target.value as AssetType;
              onChange({ assetId: "", newAsset: { symbol: h.newAsset?.symbol ?? "", name: h.newAsset?.name ?? "", type, riskLevel: DEFAULT_RISK[type] } });
            }}
            aria-label="Type"
          >
            {Object.entries(ASSET_TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select
            value={h.newAsset?.riskLevel ?? "HIGH"}
            onChange={(e) => onChange({ newAsset: { ...(h.newAsset ?? { symbol: "", name: "", type: "STOCK" }), riskLevel: e.target.value as RiskLevel } })}
            aria-label="Risk level"
          >
            {RISK_LEVELS.map((r) => (
              <option key={r} value={r}>
                {RISK_SHORT[r]} risk
              </option>
            ))}
          </Select>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {asset && <Badge>{ASSET_TYPE_LABEL[asset.type]}</Badge>}
        {risk && <Badge className={RISK_BADGE[risk]}>{RISK_SHORT[risk]} risk</Badge>}
        <button
          type="button"
          className="ml-auto min-h-9 font-medium text-brand hover:underline"
          onClick={() => {
            setCustom(!custom);
            onChange(custom ? { newAsset: undefined } : { assetId: "", newAsset: { symbol: "", name: "", type: "STOCK", riskLevel: "HIGH" } });
          }}
        >
          {custom ? "Pick from the list" : "Not listed? Add it"}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Field label="Quantity">
          <Input type="number" inputMode="decimal" min={0} step="any" value={h.quantity} onChange={(e) => onChange({ quantity: e.target.value })} />
        </Field>
        <Field label="Avg cost">
          <Input type="number" inputMode="decimal" min={0} step="any" value={h.avgCost} onChange={(e) => onChange({ avgCost: e.target.value })} />
        </Field>
        <Field label="Price today">
          <Input type="number" inputMode="decimal" min={0} step="any" value={h.currentPrice} onChange={(e) => onChange({ currentPrice: e.target.value })} placeholder="optional" />
        </Field>
      </div>
      {(asset?.type ?? h.newAsset?.type) === "STOCK" && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-medium text-muted">How do you play this stock? (optional)</p>
          <StrategyToggle value={h.strategy ?? null} onChange={(v) => onChange({ strategy: v })} />
        </div>
      )}
      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span>
          {n(h.quantity) > 0 && n(h.avgCost) > 0 ? `Cost ${fmtMoney(n(h.quantity) * n(h.avgCost))}` : "For certificates and T-bills: quantity 1, cost = amount invested"}
        </span>
        <button type="button" onClick={onRemove} className="min-h-9 px-2 font-medium text-down hover:underline">
          Remove
        </button>
      </div>
    </div>
  );
}

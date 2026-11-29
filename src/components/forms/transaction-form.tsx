"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { saveTransaction, type FormState } from "@/app/actions/data";
import { StrategyToggle } from "@/components/strategy-select";
import { Button, Field, Input, Select } from "@/components/ui";
import { ASSET_TYPE_LABEL, cn, fmtMoney, fmtNum, TX_TYPE_LABEL } from "@/lib/format";
import { STRATEGY_HINT } from "@/lib/portfolio/strategy";
import type { Strategy } from "@/lib/portfolio/types";

type Account = { id: string; nickname: string; currency: string };
type Asset = { id: string; symbol: string; name: string; type: string };
export type TxDefaults = {
  id?: string;
  accountId?: string;
  type?: string;
  assetId?: string | null;
  quantity?: number | null;
  price?: number | null;
  amount?: number | null;
  fees?: number | null;
  date?: string;
  note?: string | null;
};

const TYPES = ["DEPOSIT", "BUY", "SELL", "DIVIDEND", "WITHDRAWAL", "FEE", "ADJUSTMENT"] as const;

export function TransactionForm({
  accounts,
  assets,
  defaults = {},
  saved,
  strategies = {},
  balances = { cash: {}, qty: {} },
}: {
  accounts: Account[];
  assets: Asset[];
  defaults?: TxDefaults;
  saved?: boolean;
  /** This user's current fundamental/technical marking per asset id. */
  strategies?: Record<string, Strategy>;
  /** Current cash per account id and shares per "accountId::assetId" (excluding the edited row). */
  balances?: { cash: Record<string, number>; qty: Record<string, number> };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveTransaction, undefined);
  const [type, setType] = useState<string>(defaults.type ?? "DEPOSIT");
  const [qty, setQty] = useState(defaults.quantity?.toString() ?? "");
  const [price, setPrice] = useState(defaults.price?.toString() ?? "");
  const [amount, setAmount] = useState(defaults.type === "BUY" || defaults.type === "SELL" ? "" : (defaults.amount?.toString() ?? ""));
  const [assetQuery, setAssetQuery] = useState("");
  const [assetId, setAssetId] = useState(defaults.assetId ?? "");
  const [strategy, setStrategy] = useState<Strategy | null>(defaults.assetId ? (strategies[defaults.assetId] ?? null) : null);
  const [existing, setExisting] = useState(false);
  const [accountId, setAccountId] = useState(defaults.accountId ?? accounts[0]?.id ?? "");
  const [fees, setFees] = useState(defaults.fees?.toString() ?? "");
  // Every field is controlled so nothing is lost or silently changed when a save is rejected.
  const [date, setDate] = useState(defaults.date ?? new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState(defaults.note ?? "");
  const [currentPrice, setCurrentPrice] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  // A saved adjustment was never counted; a new one makes the user choose.
  const [counts, setCounts] = useState(defaults.type === "ADJUSTMENT" ? "0" : "");
  const lowering = Number(amount) < 0;
  const isTransfer = type === "TRANSFER";
  // A transfer is saved as two linked rows, so it is only offered when adding.
  const types = defaults.id || accounts.length < 2 ? TYPES : [...TYPES, "TRANSFER" as const];
  const destinations = accounts.filter((a) => a.id !== accountId);
  const destinationId = destinations.some((a) => a.id === toAccountId) ? toAccountId : (destinations[0]?.id ?? "");
  const account = accounts.find((a) => a.id === accountId);
  const selectedAsset = assets.find((a) => a.id === assetId);
  const isTrade = type === "BUY" || type === "SELL";
  const needsAsset = isTrade || isTransfer || type === "DIVIDEND";

  const total = useMemo(() => {
    const q = Number(qty);
    const p = Number(price);
    if (q > 0 && p > 0) return q * p;
    return null;
  }, [qty, price]);
  const derivedQty = !qty && Number(amount) > 0 && Number(price) > 0 ? Number(amount) / Number(price) : null;

  // Live balance hint: what this broker has now vs. what this transaction needs.
  const cashNow = balances.cash[accountId] ?? 0;
  const heldNow = balances.qty[`${accountId}::${assetId}`] ?? 0;
  const tradeQty = Number(qty) > 0 ? Number(qty) : (derivedQty ?? 0);
  const tradeValue = tradeQty * (Number(price) || 0);
  const feeNum = Number(fees) || 0;
  const hint: { text: string; short: boolean } | null = (() => {
    if (!account) return null;
    const cur = account.currency;
    if (type === "WITHDRAWAL" || type === "FEE") {
      const need = Number(amount) || 0;
      return { text: `Cash in ${account.nickname} now: ${fmtMoney(cashNow, cur)}`, short: need > cashNow + 0.005 };
    }
    if (type === "BUY" && !existing) {
      const need = tradeValue + feeNum;
      return {
        text: `Cash in ${account.nickname} now: ${fmtMoney(cashNow, cur)}${need > 0 ? ` · this buy costs ${fmtMoney(need, cur)}` : ""}`,
        short: need > cashNow + 0.005,
      };
    }
    if ((type === "SELL" || isTransfer) && selectedAsset) {
      const wanted = isTransfer ? Number(qty) || 0 : tradeQty;
      return { text: `You hold ${fmtNum(heldNow)} ${selectedAsset.symbol} in ${account.nickname}`, short: wanted > heldNow + 1e-6 };
    }
    return null;
  })();

  const filteredAssets = assets.filter((a) => !assetQuery || `${a.symbol} ${a.name}`.toLowerCase().includes(assetQuery.toLowerCase()));

  return (
    <form
      action={action}
      className="space-y-5"
      // React resets a form after its action runs, which snaps controlled <select>s (broker,
      // asset) back to their first option while our state still holds the chosen one; a retry
      // after a validation error could then save to the wrong broker. Cancelling the native
      // reset keeps what the user entered (and the form still works before JS loads).
      onReset={(e) => e.preventDefault()}
    >
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="type" value={type} />

      <div>
        <span className="mb-1.5 block text-xs font-medium text-muted">Type</span>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {types.map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setType(t)}
              className={cn(
                "min-h-11 rounded-xl border text-sm font-medium transition-colors",
                type === t ? "border-brand bg-brand-soft text-brand-dark" : "border-line text-muted hover:bg-surface",
              )}
            >
              {t === "TRANSFER" ? "Transfer" : TX_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={isTransfer ? "From broker" : "Broker account"}>
          <Select name="accountId" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nickname} ({a.currency})
              </option>
            ))}
          </Select>
        </Field>
        {isTransfer && (
          <Field label="To broker">
            <Select name="toAccountId" value={destinationId} onChange={(e) => setToAccountId(e.target.value)} required>
              {destinations.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nickname} ({a.currency})
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Date">
          <Input name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </div>

      {needsAsset && (
        <Field label="Asset" hint={<Link href="/assets" className="text-brand hover:underline">Can’t find it? Add a custom asset</Link>}>
          <Input placeholder="Search symbol or name…" value={assetQuery} onChange={(e) => setAssetQuery(e.target.value)} className="mb-2" />
          <Select
            name="assetId"
            value={assetId}
            onChange={(e) => {
              setAssetId(e.target.value);
              setStrategy(strategies[e.target.value] ?? null);
            }}
            required
            size={1}
          >
            <option value="" disabled>
              Choose asset…
            </option>
            {filteredAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.symbol} — {a.name} ({ASSET_TYPE_LABEL[a.type]})
              </option>
            ))}
          </Select>
        </Field>
      )}

      {type === "BUY" && !defaults.id && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-3 text-sm">
          <input type="checkbox" name="existing" value="1" checked={existing} onChange={(e) => setExisting(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
          <span>
            <span className="font-medium">I already owned this before I started tracking</span>
            <span className="mt-0.5 block text-muted">
              For a holding you forgot when setting up. It&apos;s added at your average cost without taking cash out of the broker or changing net deposits.
            </span>
          </span>
        </label>
      )}

      {isTrade && selectedAsset?.type === "STOCK" && (
        <Field
          label="Strategy for this stock"
          hint={strategy ? STRATEGY_HINT[strategy] : "Optional. Fundamental = hold for years, Technical = short-term trading. Tap again to clear."}
        >
          <StrategyToggle name="strategy" value={strategy} onChange={setStrategy} />
        </Field>
      )}

      {isTrade ? (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Quantity (shares / units)">
              <Input name="quantity" type="number" step="any" min="0" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
            <Field label={existing && type === "BUY" ? "Average cost per unit" : "Price / NAV per unit"}>
              <Input name="price" type="number" step="any" min="0" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
            </Field>
          </div>
          <Field
            label="…or total amount invested"
            hint={derivedQty ? `≈ ${fmtNum(derivedQty, 6)} units` : "Handy for funds: enter the amount and NAV, and we work out the units."}
          >
            <Input name="amount" type="number" step="any" min="0" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!!qty} />
          </Field>
          {existing && type === "BUY" && (
            <Field label="Current price per unit (optional)" hint="Saved as today's price so the holding is valued correctly. Leave empty to value it at your average cost.">
              <Input name="currentPrice" type="number" step="any" min="0" inputMode="decimal" value={currentPrice} onChange={(e) => setCurrentPrice(e.target.value)} />
            </Field>
          )}
        </>
      ) : isTransfer ? (
        <Field label="Quantity to move" hint="The units move with their average cost. No cash changes in either broker.">
          <Input name="quantity" type="number" step="any" min="0" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
      ) : (
        <Field
          label={type === "DIVIDEND" ? "Dividend amount (gross)" : type === "ADJUSTMENT" ? "Cash adjustment (+ or −)" : "Amount"}
          hint={type === "ADJUSTMENT" ? "Changes the broker’s cash. Use a minus sign to reduce it." : undefined}
        >
          <Input name="amount" type="number" step="any" min={type === "ADJUSTMENT" ? undefined : "0"} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
      )}

      {type === "ADJUSTMENT" && (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-xs font-medium text-muted">Why is the cash changing?</legend>
          {[
            {
              value: "1",
              title: lowering ? "Money I took out, or a deposit that shouldn’t be there" : "Money I put in, or a withdrawal that shouldn’t be there",
              body: `Net deposits go ${lowering ? "down" : "up"}. Saved as a ${lowering ? "withdrawal" : "deposit"}.`,
            },
            { value: "0", title: "Something else: fees, gains or a small difference", body: "Net deposits stay the same, so this counts towards your return." },
          ].map((o) => (
            <label key={o.value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-3 text-sm">
              <input type="radio" name="counts" value={o.value} checked={counts === o.value} onChange={() => setCounts(o.value)} required className="mt-0.5 size-4 accent-[var(--color-brand)]" />
              <span>
                <span className="font-medium">{o.title}</span>
                <span className="mt-0.5 block text-muted">{o.body}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {!isTransfer && type !== "DEPOSIT" && type !== "WITHDRAWAL" && type !== "FEE" && type !== "ADJUSTMENT" && (
        <Field label={type === "DIVIDEND" ? "Tax withheld" : "Fees & commission"}>
          <Input name="fees" type="number" step="any" min="0" inputMode="decimal" value={fees} onChange={(e) => setFees(e.target.value)} placeholder="0" />
        </Field>
      )}

      <Field label="Note (optional)">
        <Input name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      </Field>

      {total != null && isTrade && (
        <p className="rounded-xl bg-surface px-3 py-2 text-sm">
          Trade value: <span className="font-semibold tabular-nums">{fmtNum(total, 2)}</span>
        </p>
      )}
      {hint && (
        <p className={cn("rounded-xl px-3 py-2 text-sm", hint.short ? "bg-red-50 text-down" : "bg-surface text-muted")} role={hint.short ? "alert" : undefined}>
          {hint.text}
          {hint.short && (type === "SELL" || isTransfer ? " — that’s more than you hold." : " — not enough cash. Add a deposit first or lower the amount.")}
        </p>
      )}
      {saved && !state?.error && <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">Saved. Add the next one.</p>}
      {state?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {!defaults.id && (
          <Button type="submit" name="again" value="1" variant="secondary" disabled={pending}>
            Save &amp; add another
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : defaults.id ? "Save changes" : "Save transaction"}
        </Button>
      </div>
    </form>
  );
}

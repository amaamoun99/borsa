import { Badge, M } from "@/components/ui";
import { ASSET_TYPE_LABEL, fmtDate, fmtMoney, fmtNum, fmtPct, toneClass } from "@/lib/format";
import { RISK_BADGE, RISK_SHORT } from "@/lib/portfolio/risk";
import { StrategySelect } from "@/components/strategy-select";
import { STRATEGY_BADGE, STRATEGY_LABEL } from "@/lib/portfolio/strategy";
import type { RiskLevel, Strategy } from "@/lib/portfolio/types";

export type HoldingRowView = {
  id: string;
  symbol: string;
  name: string;
  type: string;
  risk?: RiskLevel;
  strategy?: Strategy | null;
  quantity: number;
  avgCost: number;
  price: number | null;
  priceDate: string | null;
  value: number;
  unrealized: number;
  unrealizedPct: number;
  realized: number;
  weight: number;
  brokers: string[];
};

/** Fundamental/technical tag for stocks: a picker when editable, otherwise a badge. */
function StrategyTag({ r, editable }: { r: HoldingRowView; editable?: boolean }) {
  if (r.type !== "STOCK") return null;
  if (editable) return <StrategySelect assetId={r.id} value={r.strategy ?? null} />;
  return r.strategy ? <Badge className={STRATEGY_BADGE[r.strategy]}>{STRATEGY_LABEL[r.strategy]}</Badge> : null;
}

export function HoldingsList({ rows, currency, editable }: { rows: HoldingRowView[]; currency: string; editable?: boolean }) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-5 py-3 font-medium">Asset</th>
              <th className="px-3 py-3 text-right font-medium">Qty</th>
              <th className="px-3 py-3 text-right font-medium">Avg cost</th>
              <th className="px-3 py-3 text-right font-medium">Price</th>
              <th className="px-3 py-3 text-right font-medium">Value</th>
              <th className="px-3 py-3 text-right font-medium">Unrealised P&amp;L</th>
              <th className="px-5 py-3 text-right font-medium">Weight</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-surface/60">
                <td className="px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{r.symbol}</span>
                    <Badge>{ASSET_TYPE_LABEL[r.type]}</Badge>
                    {r.risk && <Badge className={RISK_BADGE[r.risk]}>{RISK_SHORT[r.risk]}</Badge>}
                    <StrategyTag r={r} editable={editable} />
                  </div>
                  <p className="max-w-xs truncate text-xs text-muted">
                    {r.name} · {r.brokers.join(", ")}
                  </p>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{fmtNum(r.quantity)}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <M>{fmtNum(r.avgCost, 4)}</M>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {r.price != null ? fmtNum(r.price, 4) : "—"}
                  {r.priceDate && <p className="text-[11px] text-muted">{fmtDate(r.priceDate)}</p>}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">
                  <M>{fmtMoney(r.value, currency)}</M>
                </td>
                <td className={`whitespace-nowrap px-3 py-3 text-right tabular-nums ${toneClass(r.unrealized)}`}>
                  <M>{fmtMoney(r.unrealized, currency, { sign: true })}</M>
                  <p className="text-xs">{fmtPct(r.unrealizedPct, { sign: true })}</p>
                </td>
                <td className="px-5 py-3 text-right tabular-nums">{fmtPct(r.weight)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className="divide-y divide-line lg:hidden">
        {rows.map((r) => (
          <li key={r.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.symbol}</span>
                  <Badge>{ASSET_TYPE_LABEL[r.type]}</Badge>
                    {r.risk && <Badge className={RISK_BADGE[r.risk]}>{RISK_SHORT[r.risk]}</Badge>}
                    <StrategyTag r={r} editable={editable} />
                </div>
                <p className="truncate text-xs text-muted">{r.name}</p>
              </div>
              <div className="shrink-0 text-right">
                <M className="block font-semibold">{fmtMoney(r.value, currency)}</M>
                <span className={`text-xs ${toneClass(r.unrealized)}`}>
                  <M>{fmtMoney(r.unrealized, currency, { sign: true })}</M> · {fmtPct(r.unrealizedPct, { sign: true })}
                </span>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-surface p-3 text-xs">
              <div>
                <dt className="text-muted">Qty</dt>
                <dd className="font-medium tabular-nums">{fmtNum(r.quantity)}</dd>
              </div>
              <div>
                <dt className="text-muted">Avg cost</dt>
                <dd className="font-medium tabular-nums">
                  <M>{fmtNum(r.avgCost, 3)}</M>
                </dd>
              </div>
              <div>
                <dt className="text-muted">Price</dt>
                <dd className="font-medium tabular-nums">{r.price != null ? fmtNum(r.price, 3) : "—"}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted">
              {r.brokers.join(", ")} · {fmtPct(r.weight)} of portfolio
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn, fmtMoney, fmtPct } from "@/lib/format";

export const PALETTE = ["#16A34A", "#0EA5E9", "#F59E0B", "#6366F1", "#EC4899", "#14B8A6", "#F97316", "#8B5CF6", "#64748B", "#84CC16"];

const axisProps = { stroke: "#94A3B8", fontSize: 11, tickLine: false, axisLine: false } as const;
const compact = (v: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);

function TooltipBox({ title, rows }: { title?: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-lg">
      {title && <p className="mb-1 font-medium text-ink">{title}</p>}
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 text-muted">
          {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
          {r.label}: <span className="font-medium text-ink tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

/* ---------- Value vs net deposits over time ---------- */

const RANGES = [
  { key: "1M", days: 30 },
  { key: "3M", days: 91 },
  { key: "6M", days: 182 },
  { key: "1Y", days: 365 },
  { key: "All", days: Infinity },
] as const;

export function ValueChart({ data, currency = "EGP" }: { data: { date: string; value: number; netDeposits: number }[]; currency?: string }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("All");
  const shown = useMemo(() => {
    const r = RANGES.find((x) => x.key === range)!;
    if (!Number.isFinite(r.days) || data.length === 0) return data;
    const cutoff = new Date(data[data.length - 1].date).getTime() - r.days * 86400000;
    const s = data.filter((d) => new Date(d.date).getTime() >= cutoff);
    return s.length > 1 ? s : data.slice(-2);
  }, [data, range]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={cn("min-h-9 rounded-lg px-3 text-xs font-medium", range === r.key ? "bg-brand-soft text-brand-dark" : "text-muted hover:bg-surface")}
          >
            {r.key}
          </button>
        ))}
      </div>
      <div className="h-64 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={shown} margin={{ top: 5, right: 4, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="gValue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#16A34A" stopOpacity={0.25} />
                <stop offset="100%" stopColor="#16A34A" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#F1F5F9" vertical={false} />
            <XAxis dataKey="date" {...axisProps} minTickGap={40} tickFormatter={(d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} />
            <YAxis {...axisProps} width={48} tickFormatter={compact} domain={["auto", "auto"]} />
            <Tooltip
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={new Date(label as string).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    rows={[
                      { label: "Value", value: fmtMoney(Number(payload[0].payload.value), currency), color: "#16A34A" },
                      { label: "Net deposits", value: fmtMoney(Number(payload[0].payload.netDeposits), currency), color: "#94A3B8" },
                    ]}
                  />
                ) : null
              }
            />
            <Area type="stepAfter" dataKey="netDeposits" stroke="#94A3B8" strokeDasharray="4 4" strokeWidth={1.5} fill="none" name="Net deposits" />
            <Area type="monotone" dataKey="value" stroke="#16A34A" strokeWidth={2} fill="url(#gValue)" name="Value" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-brand" /> Portfolio value
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0 w-4 border-t border-dashed border-slate-400" /> Net deposits
        </span>
      </div>
    </div>
  );
}

/* ---------- Donut with legend ---------- */

export type Slice = { name: string; value: number; color?: string };

export function Donut({ data, currency = "EGP", centerLabel }: { data: Slice[]; currency?: string; centerLabel?: string }) {
  // The hovered/tapped slice is shown in the donut's centre instead of a floating tooltip,
  // which would sit on top of the centre label and overlap it.
  const [active, setActive] = useState<number | null>(null);
  const total = data.reduce((a, b) => a + b.value, 0);
  const slices = data.filter((d) => d.value > 0).map((d, i) => ({ ...d, color: d.color ?? PALETTE[i % PALETTE.length] }));
  if (slices.length === 0) return <p className="py-10 text-center text-sm text-muted">Nothing to show yet.</p>;
  const focus = active != null ? slices[active] : null;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative h-44 w-44 shrink-0" onMouseLeave={() => setActive(null)}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={1.5}
              stroke="none"
              isAnimationActive={false}
              onMouseEnter={(_, i) => setActive(i)}
              onClick={(_, i) => setActive((cur) => (cur === i ? null : i))}
            >
              {slices.map((s, i) => (
                <Cell key={s.name} fill={s.color} fillOpacity={active == null || active === i ? 1 : 0.35} className="cursor-pointer outline-none" />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center" aria-live="polite">
          <div className="max-w-[64%]">
            {focus ? (
              <>
                <p className="truncate text-[11px] text-muted" title={focus.name}>
                  {focus.name}
                </p>
                <p className="money text-sm font-semibold tabular-nums">{fmtMoney(focus.value, currency, { compact: true })}</p>
                <p className="text-[11px] font-medium tabular-nums" style={{ color: focus.color }}>
                  {fmtPct(focus.value / total)}
                </p>
              </>
            ) : (
              <>
                {centerLabel && <p className="text-[11px] text-muted">{centerLabel}</p>}
                <p className="money text-sm font-semibold tabular-nums">{fmtMoney(total, currency, { compact: true })}</p>
              </>
            )}
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1">
        {slices.map((s, i) => (
          <li
            key={s.name}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            className={cn("flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm transition-colors", active === i && "bg-surface")}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate text-ink">{s.name}</span>
            <span className="font-medium tabular-nums">{fmtPct(s.value / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Per-broker deposits vs value ---------- */

export function BrokerBars({ data, currency = "EGP" }: { data: { name: string; netDeposits: number; value: number }[]; currency?: string }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 5, right: 4, left: -8, bottom: 0 }} barGap={4}>
          <CartesianGrid stroke="#F1F5F9" vertical={false} />
          <XAxis dataKey="name" {...axisProps} interval={0} />
          <YAxis {...axisProps} width={48} tickFormatter={compact} />
          <Tooltip
            cursor={{ fill: "#F8FAFC" }}
            content={({ active, payload, label }) =>
              active && payload?.length ? (
                <TooltipBox
                  title={String(label)}
                  rows={[
                    { label: "Net deposits", value: fmtMoney(Number(payload[0].payload.netDeposits), currency), color: "#CBD5E1" },
                    { label: "Value", value: fmtMoney(Number(payload[0].payload.value), currency), color: "#16A34A" },
                  ]}
                />
              ) : null
            }
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="netDeposits" name="Net deposits" fill="#CBD5E1" radius={[6, 6, 0, 0]} maxBarSize={36} />
          <Bar dataKey="value" name="Value" fill="#16A34A" radius={[6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------- Target vs actual ---------- */

export function TargetActualBars({ data }: { data: { name: string; target: number; actual: number; color: string }[] }) {
  return (
    <div className="space-y-4">
      {data.map((b) => {
        const drift = b.actual - b.target;
        return (
          <div key={b.name}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: b.color }} />
                <span className="truncate">{b.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted">
                <span className="font-semibold text-ink">{b.actual.toFixed(1)}%</span> / {b.target.toFixed(0)}%
                <span className={cn("ml-2 text-xs", Math.abs(drift) < 0.05 ? "text-muted" : drift > 0 ? "text-amber-600" : "text-sky-600")}>
                  {drift > 0 ? "+" : drift < 0 ? "−" : ""}
                  {Math.abs(drift).toFixed(1)} pts
                </span>
              </span>
            </div>
            <div className="relative h-2.5 overflow-hidden rounded-full bg-surface">
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, b.actual)}%`, background: b.color }} />
              <div className="absolute top-[-3px] h-4 w-0.5 bg-ink" style={{ left: `calc(${Math.min(100, b.target)}% - 1px)` }} title={`Target ${b.target}%`} />
            </div>
          </div>
        );
      })}
      <p className="text-xs text-muted">The black tick marks each target.</p>
    </div>
  );
}

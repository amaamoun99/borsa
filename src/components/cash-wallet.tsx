import Link from "next/link";
import { Card, CardTitle, M } from "@/components/ui";
import { cn, fmtMoney } from "@/lib/format";

type Row = { id: string; name: string; broker: string; color: string; currency: string; cash: number };

/** All uninvested broker cash in one place, with quick deposit / withdraw links per broker. */
export function CashWallet({ rows, className }: { rows: Row[]; className?: string }) {
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.cash);
  return (
    <Card className={className}>
      <CardTitle>Cash wallet</CardTitle>
      <div className="mb-4 rounded-xl bg-brand-soft/50 px-4 py-3">
        <p className="text-xs text-muted">Uninvested cash across all brokers</p>
        {[...totals].map(([cur, v]) => (
          <M key={cur} className="mt-1 block text-2xl font-semibold tracking-tight">
            {fmtMoney(v, cur)}
          </M>
        ))}
        {totals.size === 0 && <p className="mt-1 text-sm text-muted">No broker accounts yet.</p>}
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <Link href={`/accounts/${r.id}`} className="flex min-w-0 items-center gap-2 text-sm font-medium hover:underline">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
              <span className="truncate">{r.name}</span>
            </Link>
            <div className="flex items-center gap-1">
              <M className={cn("mr-2 text-sm font-semibold", r.cash < -0.005 && "text-down")}>{fmtMoney(r.cash, r.currency)}</M>
              <Link href={`/transactions/new?account=${r.id}&type=DEPOSIT`} className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-medium text-brand hover:bg-brand-soft">
                Deposit
              </Link>
              <Link
                href={`/transactions/new?account=${r.id}&type=WITHDRAWAL`}
                className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-medium text-muted hover:bg-surface hover:text-ink"
              >
                Withdraw
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

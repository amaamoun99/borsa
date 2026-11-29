import Link from "next/link";
import { Badge, Card, EmptyState, LinkButton, M, PageHeader, Select } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { cn, fmtDate, fmtMoney, fmtNum, TX_TYPE_LABEL } from "@/lib/format";
import { cashEffect } from "@/lib/portfolio/engine";

export const dynamic = "force-dynamic";

const TONE: Record<string, string> = {
  DEPOSIT: "bg-brand-soft text-brand-dark",
  WITHDRAWAL: "bg-amber-50 text-amber-700",
  BUY: "bg-sky-50 text-sky-700",
  SELL: "bg-violet-50 text-violet-700",
  DIVIDEND: "bg-emerald-50 text-emerald-700",
  FEE: "bg-red-50 text-down",
  ADJUSTMENT: "bg-slate-100 text-slate-700",
  TRANSFER_IN: "bg-indigo-50 text-indigo-700",
  TRANSFER_OUT: "bg-indigo-50 text-indigo-700",
};

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<{ account?: string; type?: string }> }) {
  const { account, type } = await searchParams;
  const user = await requireUser();
  const accounts = await db.brokerAccount.findMany({ where: { userId: user.id }, include: { broker: true } });
  const txs = await db.transaction.findMany({
    where: { account: { userId: user.id }, ...(account ? { accountId: account } : {}), ...(type ? { type: type as never } : {}) },
    include: { asset: true, account: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 500,
  });

  const rows = txs.map((t) => {
    const amount = Number(t.amount);
    const fees = Number(t.fees);
    const cash = cashEffect({ id: t.id, accountId: t.accountId, type: t.type, amount, fees, date: t.date });
    return { ...t, amountN: amount, feesN: fees, cash };
  });

  return (
    <>
      <PageHeader title="Transactions" subtitle="Deposits, withdrawals, buys, sells and dividends across all brokers." action={<LinkButton href="/transactions/new">Add transaction</LinkButton>} />

      <form className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Select name="account" defaultValue={account ?? ""} className="sm:w-56">
          <option value="">All brokers</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nickname}
            </option>
          ))}
        </Select>
        <Select name="type" defaultValue={type ?? ""} className="sm:w-44">
          <option value="">All types</option>
          {Object.entries(TX_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <button className="col-span-2 min-h-11 rounded-xl border border-line px-4 text-sm font-medium hover:bg-surface sm:col-span-1">Filter</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title="No transactions" body="Start with a deposit into one of your broker accounts." action={<LinkButton href="/transactions/new">Add transaction</LinkButton>} />
      ) : (
        <Card className="p-0 sm:p-0">
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Broker</th>
                  <th className="px-3 py-3 font-medium">Asset</th>
                  <th className="px-3 py-3 text-right font-medium">Qty × Price</th>
                  <th className="px-3 py-3 text-right font-medium">Fees</th>
                  <th className="px-3 py-3 text-right font-medium">Cash effect</th>
                  <th className="px-5 py-3"><span className="sr-only">Edit</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((t) => (
                  <tr key={t.id} className="hover:bg-surface/60">
                    <td className="px-5 py-3 whitespace-nowrap">
                      <Link href={`/transactions/${t.id}`} className="hover:underline">
                        {fmtDate(t.date)}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <Badge className={TONE[t.type]}>{TX_TYPE_LABEL[t.type]}</Badge>
                    </td>
                    <td className="px-3 py-3">{t.account.nickname}</td>
                    <td className="px-3 py-3 font-medium">{t.asset?.symbol ?? "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{t.quantity ? `${fmtNum(Number(t.quantity))}${t.price ? ` × ${fmtNum(Number(t.price))}` : ""}` : "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted">{t.feesN ? <M>{fmtNum(t.feesN, 2)}</M> : "—"}</td>
                    <td className={cn("px-3 py-3 text-right font-semibold tabular-nums", t.cash >= 0 ? "text-up" : "text-ink")}>
                      {t.type.startsWith("TRANSFER") ? "—" : <M>{fmtMoney(t.cash, t.account.currency, { sign: true })}</M>}
                    </td>
                    <td className="px-5 py-2 text-right">
                      <Link href={`/transactions/${t.id}`} className="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-medium text-brand hover:bg-brand-soft">
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-line lg:hidden">
            {rows.map((t) => (
              <li key={t.id}>
                <Link href={`/transactions/${t.id}`} className="flex items-center justify-between gap-3 p-4 active:bg-surface">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge className={TONE[t.type]}>{TX_TYPE_LABEL[t.type]}</Badge>
                      {t.asset && <span className="font-medium">{t.asset.symbol}</span>}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted">
                      {fmtDate(t.date)} · {t.account.nickname}
                      {t.quantity ? ` · ${fmtNum(Number(t.quantity))}${t.price ? ` × ${fmtNum(Number(t.price))}` : ""}` : ""}
                    </p>
                  </div>
                  {!t.type.startsWith("TRANSFER") && (
                    <M className={cn("shrink-0 text-sm font-semibold", t.cash >= 0 ? "text-up" : "text-ink")}>{fmtMoney(t.cash, t.account.currency, { sign: true })}</M>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

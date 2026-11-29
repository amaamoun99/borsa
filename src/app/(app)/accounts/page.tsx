import Link from "next/link";
import { Card, CardTitle, LinkButton, M, PageHeader } from "@/components/ui";
import { CashWallet } from "@/components/cash-wallet";
import { AccountForm } from "@/components/forms/account-form";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtMoney, fmtPct, toneClass } from "@/lib/format";
import { PHYSICAL_GOLD_BROKER } from "@/lib/portfolio/gold";
import { loadPortfolio, perAccount } from "@/lib/portfolio/load";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const user = await requireUser();
  const [p, brokers] = await Promise.all([loadPortfolio(user.id), db.broker.findMany({ where: { name: { not: PHYSICAL_GOLD_BROKER } }, orderBy: { name: "asc" } })]);
  const rows = perAccount(p);
  return (
    <>
      <PageHeader
        title="Brokers"
        subtitle="Each app you invest with: Thndr, Telda and more."
        action={
          <LinkButton href="/onboarding" variant="secondary">
            Run setup guide
          </LinkButton>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {rows.length === 0 && <Card className="text-sm text-muted">No broker accounts yet. Add one to get started.</Card>}
          {rows.map((r) => (
            <Link key={r.id} href={`/accounts/${r.id}`} className="block">
              <Card className="transition-colors hover:bg-surface">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold text-white" style={{ background: r.color }}>
                      {r.broker.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{r.name}</p>
                      <p className="text-xs text-muted">{r.broker}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <M className="block font-semibold">{fmtMoney(r.value, user.baseCurrency)}</M>
                    <span className={`text-xs ${toneClass(r.totalReturn)}`}>
                      <M>{fmtMoney(r.totalReturn, user.baseCurrency, { sign: true })}</M> · {fmtPct(r.returnPct, { sign: true })}
                    </span>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-surface p-3 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-muted">Net deposits</p>
                    <M className="font-medium">{fmtMoney(r.netDeposits, user.baseCurrency)}</M>
                  </div>
                  <div>
                    <p className="text-muted">Cash</p>
                    <M className="font-medium">{fmtMoney(r.cash, user.baseCurrency)}</M>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
        <div className="space-y-4">
        {rows.length > 0 && <CashWallet rows={rows.filter((r) => r.broker !== PHYSICAL_GOLD_BROKER)} />}
        <Card className="h-fit">
          <CardTitle>Add broker account</CardTitle>
          <AccountForm brokers={brokers.map((b) => ({ id: b.id, name: b.name }))} />
        </Card>
        </div>
      </div>
    </>
  );
}

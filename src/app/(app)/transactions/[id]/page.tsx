import { notFound } from "next/navigation";
import { TransactionForm } from "@/components/forms/transaction-form";
import { DeleteTransaction } from "@/components/forms/delete-transaction";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtNum } from "@/lib/format";
import { loadUserAssets } from "@/lib/portfolio/assets";
import { OWN_BROKERS } from "@/lib/portfolio/savings";
import { loadBalances } from "@/lib/portfolio/ledger-check";

export const dynamic = "force-dynamic";

export default async function EditTransaction({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const tx = await db.transaction.findFirst({ where: { id, account: { userId: user.id } } });
  if (!tx) notFound();
  if (tx.transferId && (await db.ipoSubscription.findFirst({ where: { id: tx.transferId } }))) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="IPO entry" />
        <Card>
          <p className="text-sm">This entry from {fmtDate(tx.date)} belongs to an IPO subscription. Record the allocation or remove it on the IPO page.</p>
          <LinkButton href="/ipo" variant="secondary" className="mt-3">
            Open IPOs
          </LinkButton>
        </Card>
      </div>
    );
  }
  if (tx.transferId && !tx.type.startsWith("TRANSFER")) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Savings entry" />
        <Card>
          <p className="text-sm">
            This entry from {fmtDate(tx.date)} was recorded on the Gold or Currency page, together with its matching {tx.type === "BUY" || tx.type === "DEPOSIT" ? "deposit and purchase" : "sale and withdrawal"}.
          </p>
          <p className="mt-2 text-sm text-muted">To change it, delete it (both parts go) and add it again.</p>
        </Card>
        <DeleteTransaction id={tx.id} />
      </div>
    );
  }
  if (tx.transferId) {
    const legs = await db.transaction.findMany({
      where: { transferId: tx.transferId, account: { userId: user.id } },
      include: { account: true, asset: true },
    });
    const from = legs.find((l) => l.type === "TRANSFER_OUT")?.account.nickname ?? "a removed broker";
    const to = legs.find((l) => l.type === "TRANSFER_IN")?.account.nickname ?? "a removed broker";
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Transfer" />
        <Card>
          <p className="text-sm">
            {fmtNum(Number(tx.quantity))} {legs[0].asset?.symbol} moved from {from} to {to} on {fmtDate(tx.date)}.
          </p>
          <p className="mt-2 text-sm text-muted">Transfers can&apos;t be edited. To change one, delete it and add it again.</p>
        </Card>
        <DeleteTransaction id={tx.id} />
      </div>
    );
  }
  const [accounts, assets] = await Promise.all([
    db.brokerAccount.findMany({ where: { userId: user.id, broker: { name: { notIn: OWN_BROKERS } } } }),
    loadUserAssets(user.id),
  ]);
  const settings = await db.userAsset.findMany({ where: { userId: user.id, strategy: { not: null } } });
  const balances = await loadBalances(user.id, tx.id);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Edit transaction" />
      <Card>
        <TransactionForm
          accounts={accounts.map((a) => ({ id: a.id, nickname: a.nickname, currency: a.currency }))}
          assets={assets.map((a) => ({ id: a.id, symbol: a.symbol, name: a.name, type: a.type }))}
          strategies={Object.fromEntries(settings.map((x) => [x.assetId, x.strategy!]))}
          balances={balances}
          defaults={{
            id: tx.id,
            accountId: tx.accountId,
            type: tx.type,
            assetId: tx.assetId,
            quantity: tx.quantity ? Number(tx.quantity) : null,
            price: tx.price ? Number(tx.price) : null,
            amount: Number(tx.amount),
            fees: Number(tx.fees) || null,
            date: tx.date.toISOString().slice(0, 10),
            note: tx.note,
          }}
        />
      </Card>
      <DeleteTransaction id={tx.id} />
    </div>
  );
}

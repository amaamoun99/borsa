import { notFound } from "next/navigation";
import { TransactionForm } from "@/components/forms/transaction-form";
import { DeleteTransaction } from "@/components/forms/delete-transaction";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadUserAssets } from "@/lib/portfolio/assets";
import { loadBalances } from "@/lib/portfolio/ledger-check";

export const dynamic = "force-dynamic";

export default async function EditTransaction({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const tx = await db.transaction.findFirst({ where: { id, account: { userId: user.id } } });
  if (!tx) notFound();
  const [accounts, assets] = await Promise.all([
    db.brokerAccount.findMany({ where: { userId: user.id } }),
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

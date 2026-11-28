import { notFound } from "next/navigation";
import { deleteTransaction } from "@/app/actions/data";
import { TransactionForm } from "@/components/forms/transaction-form";
import { Button, Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function EditTransaction({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const tx = await db.transaction.findFirst({ where: { id, account: { userId: user.id } } });
  if (!tx) notFound();
  const [accounts, assets] = await Promise.all([
    db.brokerAccount.findMany({ where: { userId: user.id } }),
    db.asset.findMany({ where: { OR: [{ ownerId: null }, { ownerId: user.id }] }, orderBy: [{ type: "asc" }, { symbol: "asc" }] }),
  ]);
  const settings = await db.userAsset.findMany({ where: { userId: user.id, strategy: { not: null } } });
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Edit transaction" />
      <Card>
        <TransactionForm
          accounts={accounts.map((a) => ({ id: a.id, nickname: a.nickname, currency: a.currency }))}
          assets={assets.map((a) => ({ id: a.id, symbol: a.symbol, name: a.name, type: a.type }))}
          strategies={Object.fromEntries(settings.map((x) => [x.assetId, x.strategy!]))}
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
      <form action={deleteTransaction} className="mt-4">
        <input type="hidden" name="id" value={tx.id} />
        <Button variant="danger" type="submit" className="w-full sm:w-auto">
          Delete transaction
        </Button>
      </form>
    </div>
  );
}

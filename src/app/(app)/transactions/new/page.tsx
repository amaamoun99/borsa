import { TransactionForm } from "@/components/forms/transaction-form";
import { Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewTransaction({ searchParams }: { searchParams: Promise<{ account?: string; saved?: string }> }) {
  const { account, saved } = await searchParams;
  const user = await requireUser();
  const [accounts, assets] = await Promise.all([
    db.brokerAccount.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } }),
    db.asset.findMany({ where: { OR: [{ ownerId: null }, { ownerId: user.id }] }, orderBy: [{ type: "asc" }, { symbol: "asc" }] }),
  ]);
  const settings = await db.userAsset.findMany({ where: { userId: user.id, strategy: { not: null } } });
  if (accounts.length === 0)
    return <EmptyState title="Add a broker first" body="Transactions belong to a broker account (e.g. Thndr)." action={<LinkButton href="/accounts">Add broker</LinkButton>} />;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Add transaction" />
      <Card>
        <TransactionForm
          accounts={accounts.map((a) => ({ id: a.id, nickname: a.nickname, currency: a.currency }))}
          assets={assets.map((a) => ({ id: a.id, symbol: a.symbol, name: a.name, type: a.type }))}
          strategies={Object.fromEntries(settings.map((x) => [x.assetId, x.strategy!]))}
          defaults={{ accountId: account }}
          saved={saved === "1"}
        />
      </Card>
    </div>
  );
}

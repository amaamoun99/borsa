import { TransactionForm } from "@/components/forms/transaction-form";
import { Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadUserAssets } from "@/lib/portfolio/assets";
import { PHYSICAL_GOLD_BROKER } from "@/lib/portfolio/gold";
import { loadBalances } from "@/lib/portfolio/ledger-check";

export const dynamic = "force-dynamic";

export default async function NewTransaction({ searchParams }: { searchParams: Promise<{ account?: string; saved?: string; type?: string }> }) {
  const { account, saved, type } = await searchParams;
  const startType = ["DEPOSIT", "WITHDRAWAL", "BUY", "SELL", "DIVIDEND", "FEE", "ADJUSTMENT"].includes(type ?? "") ? type : undefined;
  const user = await requireUser();
  const [accounts, assets] = await Promise.all([
    db.brokerAccount.findMany({ where: { userId: user.id, broker: { name: { not: PHYSICAL_GOLD_BROKER } } }, orderBy: { createdAt: "asc" } }),
    loadUserAssets(user.id),
  ]);
  const settings = await db.userAsset.findMany({ where: { userId: user.id, strategy: { not: null } } });
  const balances = await loadBalances(user.id);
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
          balances={balances}
          defaults={{ accountId: account, type: startType }}
          saved={saved === "1"}
        />
      </Card>
    </div>
  );
}

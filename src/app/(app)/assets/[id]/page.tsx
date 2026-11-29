import Link from "next/link";
import { notFound } from "next/navigation";
import { AssetEditForm } from "@/components/forms/asset-edit-form";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { applyOverrides } from "@/lib/portfolio/assets";

export const dynamic = "force-dynamic";

export default async function EditAssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const asset = await db.asset.findFirst({ where: { id, OR: [{ ownerId: null }, { ownerId: user.id }] } });
  if (!asset) notFound();
  const setting = await db.userAsset.findUnique({ where: { userId_assetId: { userId: user.id, assetId: id } } });
  const eff = applyOverrides(asset, setting);
  const own = asset.ownerId === user.id;
  const used = await db.transaction.count({ where: { assetId: id, account: { userId: user.id } } });

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={`Edit ${asset.symbol}`}
        subtitle={
          <>
            {asset.name} · used in {used} of your transaction{used === 1 ? "" : "s"} ·{" "}
            <Link href="/assets" className="text-brand hover:underline">
              All assets
            </Link>
          </>
        }
      />
      <Card>
        <AssetEditForm
          own={own}
          asset={{ id: eff.id, symbol: eff.symbol, name: eff.name, type: eff.type, riskLevel: eff.riskLevel, exchange: eff.exchange }}
          defaults={own ? undefined : { type: eff.defaultType, riskLevel: eff.defaultRisk }}
        />
      </Card>
    </div>
  );
}

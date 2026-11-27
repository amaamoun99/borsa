import { AssetForm } from "@/components/forms/asset-form";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ASSET_TYPE_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const user = await requireUser();
  const assets = await db.asset.findMany({ where: { OR: [{ ownerId: null }, { ownerId: user.id }] }, orderBy: [{ type: "asc" }, { symbol: "asc" }] });
  return (
    <>
      <PageHeader title="Assets" subtitle="EGX stocks and funds you can pick in transactions. Add anything missing." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {assets.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="font-semibold">{a.symbol}</p>
                  <p className="truncate text-xs text-muted">{a.name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {a.ownerId && <Badge className="bg-brand-soft text-brand-dark">Custom</Badge>}
                  <Badge>{ASSET_TYPE_LABEL[a.type]}</Badge>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="h-fit">
          <CardTitle>Add custom asset</CardTitle>
          <AssetForm />
        </Card>
      </div>
    </>
  );
}

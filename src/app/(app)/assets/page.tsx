import Link from "next/link";
import { AssetForm } from "@/components/forms/asset-form";
import { Badge, Card, CardTitle, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ASSET_TYPE_LABEL } from "@/lib/format";
import { loadUserAssets } from "@/lib/portfolio/assets";
import { RISK_BADGE, RISK_SHORT } from "@/lib/portfolio/risk";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const user = await requireUser();
  const assets = await loadUserAssets(user.id);
  return (
    <>
      <PageHeader title="Assets" subtitle="Stocks, funds, fixed income and gold you can pick in transactions. Tap any asset to edit it." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-0 sm:p-0 lg:col-span-2">
          <ul className="divide-y divide-line">
            {assets.map((a) => (
              <li key={a.id}>
                <Link href={`/assets/${a.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface sm:px-5">
                  <div className="min-w-0">
                    <p className="font-semibold">{a.symbol}</p>
                    <p className="truncate text-xs text-muted">{a.name}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {a.ownerId && <Badge className="bg-brand-soft text-brand-dark">Custom</Badge>}
                    {a.overridden && <Badge className="bg-sky-50 text-sky-700">Edited</Badge>}
                    <Badge>{ASSET_TYPE_LABEL[a.type]}</Badge>
                    <Badge className={RISK_BADGE[a.riskLevel]}>{RISK_SHORT[a.riskLevel]} risk</Badge>
                    <svg viewBox="0 0 24 24" className="size-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </div>
                </Link>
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

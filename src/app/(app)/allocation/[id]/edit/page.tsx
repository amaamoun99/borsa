import { notFound } from "next/navigation";
import { PlanBuilder } from "@/components/allocation/plan-builder";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadPortfolio } from "@/lib/portfolio/load";
import { loadActivePlan } from "@/lib/portfolio/plan";

export const dynamic = "force-dynamic";

export default async function EditPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const [plan, p] = await Promise.all([loadActivePlan(user.id, id), loadPortfolio(user.id)]);
  if (!plan) notFound();
  const held = [...new Set(p.summary.holdings.filter((h) => h.quantity > 0).map((h) => h.assetId))].map((aid) => p.assets.get(aid)!);
  return (
    <>
      <PageHeader title={`Edit “${plan.name}”`} />
      <PlanBuilder
        templates={[]}
        heldAssets={held}
        initial={{
          id: plan.id,
          name: plan.name,
          driftThreshold: Number(plan.driftThreshold),
          buckets: plan.buckets.map((b) => ({
            name: b.name,
            targetPercent: Number(b.targetPercent),
            color: b.color,
            assetTypes: b.assetTypes,
            strategies: b.strategies,
            assetIds: b.assignments.map((a) => a.assetId),
          })),
        }}
      />
    </>
  );
}

import { PlanBuilder } from "@/components/allocation/plan-builder";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadPortfolio } from "@/lib/portfolio/load";
import { loadTemplates } from "@/lib/portfolio/templates";

export const dynamic = "force-dynamic";

export default async function NewPlanPage() {
  const user = await requireUser();
  const [templates, p] = await Promise.all([loadTemplates(user.id), loadPortfolio(user.id)]);
  const held = [...new Set(p.summary.holdings.filter((h) => h.quantity > 0).map((h) => h.assetId))].map((id) => p.assets.get(id)!);
  return (
    <>
      <PageHeader title="How do you want to split your portfolio?" subtitle="Pick a ready-made template or build your own. You can change everything later." />
      <PlanBuilder templates={templates} heldAssets={held} riskProfile={user.riskProfile} />
    </>
  );
}

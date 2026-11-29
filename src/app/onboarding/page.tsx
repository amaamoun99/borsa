import Link from "next/link";
import { skipOnboarding } from "@/app/actions/onboarding";
import { Logo } from "@/components/logo";
import { OnboardingWizard } from "@/components/onboarding/wizard";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadUserAssets } from "@/lib/portfolio/assets";
import { PHYSICAL_GOLD_BROKER } from "@/lib/portfolio/gold";
import { loadTemplates } from "@/lib/portfolio/templates";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await requireUser();
  const [brokers, assets, templates, accountCount] = await Promise.all([
    db.broker.findMany({ where: { name: { not: PHYSICAL_GOLD_BROKER } }, orderBy: { name: "asc" } }),
    loadUserAssets(user.id),
    loadTemplates(user.id),
    db.brokerAccount.count({ where: { userId: user.id } }),
  ]);

  async function skip() {
    "use server";
    await skipOnboarding();
    redirect("/");
  }

  return (
    <div className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          {user.onboardedAt ? (
            <Link href="/">
              <Logo />
            </Link>
          ) : (
            <Logo />
          )}
          {user.onboardedAt ? (
            <Link href="/" className="text-sm font-medium text-muted hover:text-ink">
              Back to dashboard
            </Link>
          ) : (
            <form action={skip}>
              <button className="min-h-11 rounded-xl px-3 text-sm font-medium text-muted hover:bg-surface hover:text-ink">Skip setup</button>
            </form>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 pb-16 sm:py-10">
        <OnboardingWizard
          firstName={user.name?.split(" ")[0] ?? null}
          initialRisk={user.riskProfile}
          returning={accountCount > 0}
          brokers={brokers.map((b) => ({ id: b.id, name: b.name, color: b.color }))}
          assets={assets.map((a) => ({ id: a.id, symbol: a.symbol, name: a.name, type: a.type, riskLevel: a.riskLevel }))}
          templates={templates}
        />
      </main>
    </div>
  );
}

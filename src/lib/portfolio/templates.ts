import "server-only";
import { db } from "@/lib/db";
import type { TemplateView } from "@/components/allocation/plan-builder";

export async function loadTemplates(userId: string): Promise<TemplateView[]> {
  const rows = await db.allocationTemplate.findMany({
    where: { OR: [{ isSystem: true }, { ownerId: userId }] },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
  });
  // Keep the seeded order for system templates (50/30/20 first).
  const order = ["50 / 30 / 20", "Classic 60 / 40", "Conservative 20 / 30 / 50", "Balanced 40 / 30 / 20 / 10", "Growth 80 / 15 / 5", "Equal weight"];
  return rows
    .map((t) => ({ id: t.id, name: t.name, description: t.description, isSystem: t.isSystem, buckets: t.buckets as TemplateView["buckets"] }))
    .sort((a, b) => {
      if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
      const rank = (n: string) => (order.includes(n) ? order.indexOf(n) : 99);
      return rank(a.name) - rank(b.name);
    });
}

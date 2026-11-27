import "server-only";
import { db } from "@/lib/db";
import type { TemplateView } from "@/components/allocation/plan-builder";
import { SYSTEM_TEMPLATES } from "./allocation";

export async function loadTemplates(userId: string): Promise<TemplateView[]> {
  const rows = await db.allocationTemplate.findMany({
    where: { OR: [{ isSystem: true }, { ownerId: userId }] },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
  });
  // Keep the defined order for system templates (low → high risk).
  const order = SYSTEM_TEMPLATES.map((t) => t.name);
  return rows
    .map((t) => ({ id: t.id, name: t.name, description: t.description, isSystem: t.isSystem, riskLevel: t.riskLevel, buckets: t.buckets as TemplateView["buckets"] }))
    .sort((a, b) => {
      if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
      const rank = (n: string) => (order.includes(n) ? order.indexOf(n) : 99);
      return rank(a.name) - rank(b.name);
    });
}

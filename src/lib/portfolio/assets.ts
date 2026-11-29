import "server-only";
import type { Asset, UserAsset } from "@prisma/client";
import { db } from "@/lib/db";

export type EffectiveAsset = Asset & {
  /** True when this user changed the type or risk of a shared asset. */
  overridden: boolean;
  defaultType: Asset["type"];
  defaultRisk: Asset["riskLevel"];
};

/** Applies a user's per-asset overrides (type, risk) on top of the asset row. */
export function applyOverrides(a: Asset, s?: Pick<UserAsset, "type" | "riskLevel"> | null): EffectiveAsset {
  return {
    ...a,
    type: s?.type ?? a.type,
    riskLevel: s?.riskLevel ?? a.riskLevel,
    overridden: !!(s?.type || s?.riskLevel),
    defaultType: a.type,
    defaultRisk: a.riskLevel,
  };
}

/** Every asset this user can pick (shared + their own), with their overrides applied. */
export async function loadUserAssets(userId: string) {
  const [assets, settings] = await Promise.all([
    db.asset.findMany({ where: { OR: [{ ownerId: null }, { ownerId: userId }] }, orderBy: [{ type: "asc" }, { symbol: "asc" }] }),
    db.userAsset.findMany({ where: { userId } }),
  ]);
  const byAsset = new Map(settings.map((s) => [s.assetId, s]));
  return assets.map((a) => applyOverrides(a, byAsset.get(a.id))).sort((x, y) => x.type.localeCompare(y.type) || x.symbol.localeCompare(y.symbol));
}

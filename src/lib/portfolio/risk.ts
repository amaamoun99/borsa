import type { AssetType, RiskLevel } from "./types";

/** Default risk for a new asset of each type. Users can change it per custom asset. */
export const DEFAULT_RISK: Record<AssetType, RiskLevel> = {
  STOCK: "HIGH",
  FUND: "MEDIUM",
  FIXED_INCOME: "LOW",
  GOLD: "MEDIUM",
  CASH_LIKE: "LOW",
  CURRENCY: "MEDIUM",
};

export const RISK_LEVELS: RiskLevel[] = ["LOW", "MEDIUM", "HIGH"];

export const RISK_LABEL: Record<RiskLevel, string> = { LOW: "Low risk", MEDIUM: "Medium risk", HIGH: "High risk" };
export const RISK_SHORT: Record<RiskLevel, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };
export const RISK_COLOR: Record<RiskLevel, string> = { LOW: "#16A34A", MEDIUM: "#F59E0B", HIGH: "#DC2626" };
export const RISK_BADGE: Record<RiskLevel, string> = {
  LOW: "bg-brand-soft text-brand-dark",
  MEDIUM: "bg-amber-50 text-amber-700",
  HIGH: "bg-red-50 text-down",
};

export const RISK_PROFILE_COPY: Record<RiskLevel, { title: string; body: string }> = {
  LOW: { title: "Low", body: "Protecting what I have matters most. Small, steady returns are fine." },
  MEDIUM: { title: "Medium", body: "I want growth but can only live with moderate ups and downs." },
  HIGH: { title: "High", body: "I'm investing for the long run and can ride out big drops." },
};

/** Value-weighted risk mix, e.g. { LOW: 0.3, MEDIUM: 0.2, HIGH: 0.5 }. Cash counts as low risk. */
export function riskMix(items: { risk: RiskLevel; value: number }[]) {
  const totals: Record<RiskLevel, number> = { LOW: 0, MEDIUM: 0, HIGH: 0 };
  for (const i of items) if (i.value > 0) totals[i.risk] += i.value;
  const sum = totals.LOW + totals.MEDIUM + totals.HIGH;
  const share = (r: RiskLevel) => (sum > 0 ? totals[r] / sum : 0);
  // Simple score 1 (all low) .. 3 (all high), mapped back to a level.
  const score = sum > 0 ? share("LOW") * 1 + share("MEDIUM") * 2 + share("HIGH") * 3 : 0;
  const overall: RiskLevel | null = sum === 0 ? null : score < 1.67 ? "LOW" : score < 2.34 ? "MEDIUM" : "HIGH";
  return { totals, sum, share, score, overall };
}

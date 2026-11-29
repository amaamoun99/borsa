import type { Strategy } from "./types";

export const STRATEGIES: Strategy[] = ["FUNDAMENTAL", "TECHNICAL", "IPO"];

export const STRATEGY_LABEL: Record<Strategy, string> = { FUNDAMENTAL: "Fundamental", TECHNICAL: "Technical", IPO: "IPO" };
export const STRATEGY_HINT: Record<Strategy, string> = {
  FUNDAMENTAL: "Strong companies you buy and hold for years",
  TECHNICAL: "Short-term trades on price action",
  IPO: "Shares bought through a public offering",
};
export const STRATEGY_COLOR: Record<Strategy | "NONE", string> = { FUNDAMENTAL: "#16A34A", TECHNICAL: "#F97316", IPO: "#0284C7", NONE: "#CBD5E1" };
export const STRATEGY_BADGE: Record<Strategy, string> = {
  FUNDAMENTAL: "bg-emerald-50 text-emerald-700",
  TECHNICAL: "bg-orange-50 text-orange-700",
  IPO: "bg-sky-50 text-sky-700",
};

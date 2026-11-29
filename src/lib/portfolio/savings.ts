import { PHYSICAL_GOLD_BROKER, PHYSICAL_GOLD_COLOR } from "./gold";

/** Savings you keep yourself live under pseudo-brokers, so the ledger covers them like any account. */
export const CURRENCY_BROKER = "Currency savings";
export const OWN_BROKERS: string[] = [PHYSICAL_GOLD_BROKER, CURRENCY_BROKER];
export const isOwnBroker = (name: string) => OWN_BROKERS.includes(name);

export const OWN_KIND = {
  gold: { broker: PHYSICAL_GOLD_BROKER, color: PHYSICAL_GOLD_COLOR, page: "/gold" },
  currency: { broker: CURRENCY_BROKER, color: "#0D9488", page: "/currency" },
} as const;
export type OwnKind = keyof typeof OWN_KIND;

/** Foreign currencies you can save in. Priced as EGP for one unit. */
export const CURRENCIES = [
  { symbol: "USD", name: "US dollar" },
  { symbol: "EUR", name: "Euro" },
  { symbol: "GBP", name: "British pound" },
  { symbol: "SAR", name: "Saudi riyal" },
  { symbol: "AED", name: "UAE dirham" },
  { symbol: "KWD", name: "Kuwaiti dinar" },
] as const;
export const CURRENCY_SYMBOLS = CURRENCIES.map((c) => c.symbol) as [string, ...string[]];

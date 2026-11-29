export function fmtMoney(n: number, currency = "EGP", opts: { compact?: boolean; sign?: boolean } = {}) {
  const abs = Math.abs(n);
  const num = new Intl.NumberFormat("en-US", {
    notation: opts.compact && abs >= 100000 ? "compact" : "standard",
    minimumFractionDigits: opts.compact ? 0 : 2,
    maximumFractionDigits: opts.compact ? 1 : 2,
  }).format(abs);
  const sign = n < 0 ? "−" : opts.sign && n > 0 ? "+" : "";
  return `${sign}${currency} ${num}`;
}

export function fmtNum(n: number, max = 4) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: max }).format(n);
}

export function fmtPct(n: number | null | undefined, opts: { sign?: boolean; ratio?: boolean } = { ratio: true }) {
  if (n == null || !Number.isFinite(n)) return "—";
  const v = opts.ratio === false ? n : n * 100;
  const sign = v < 0 ? "−" : opts.sign && v > 0 ? "+" : "";
  return `${sign}${Math.abs(v).toFixed(2)}%`;
}

export function fmtDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export const toneClass = (n: number) => (n > 0.004 ? "text-up" : n < -0.004 ? "text-down" : "text-muted");

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export const ASSET_TYPE_LABEL: Record<string, string> = {
  STOCK: "Stock",
  FUND: "Fund",
  FIXED_INCOME: "Fixed income",
  GOLD: "Gold",
  CASH_LIKE: "Money market / cash",
  CURRENCY: "Foreign currency",
};

export const TX_TYPE_LABEL: Record<string, string> = {
  DEPOSIT: "Deposit",
  WITHDRAWAL: "Withdrawal",
  BUY: "Buy",
  SELL: "Sell",
  DIVIDEND: "Dividend",
  FEE: "Fee",
  ADJUSTMENT: "Adjustment",
  TRANSFER_IN: "Transfer in",
  TRANSFER_OUT: "Transfer out",
};

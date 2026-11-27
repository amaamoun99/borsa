import "server-only";
import { db } from "@/lib/db";

export interface Quote {
  symbol: string;
  price: number;
  date: Date;
  source: string;
}

/** A source of prices. Release 1 ships only the manual provider; live EGX feeds plug in here later. */
export interface PriceProvider {
  readonly name: string;
  getQuotes(symbols: string[]): Promise<Quote[]>;
}

export class ManualProvider implements PriceProvider {
  readonly name = "MANUAL";
  async getQuotes(symbols: string[]): Promise<Quote[]> {
    const assets = await db.asset.findMany({
      where: { symbol: { in: symbols } },
      include: { prices: { orderBy: { date: "desc" }, take: 1 } },
    });
    return assets
      .filter((a) => a.prices[0])
      .map((a) => ({ symbol: a.symbol, price: Number(a.prices[0].price), date: a.prices[0].date, source: a.prices[0].source }));
  }
}

/**
 * Placeholder for a third-party EGX quotes API (e.g. a free-tier provider). Not enabled until
 * its terms, latency and redistribution rights are verified.
 */
export class EgxApiProvider implements PriceProvider {
  readonly name = "EGX_API";
  async getQuotes(): Promise<Quote[]> {
    throw new Error("Live EGX provider is not configured in release 1");
  }
}

export function getProvider(): PriceProvider {
  return process.env.PRICE_PROVIDER === "egx_api" ? new EgxApiProvider() : new ManualProvider();
}

/**
 * Loads illustrative demo data into one user's account (for testing the UI).
 * Usage: npx tsx prisma/demo.ts demo@borsa.test
 * Prices and quantities are made up — not real market data.
 */
import { PrismaClient, type TxType } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Pass the user's email");
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const broker = async (name: string) => (await db.broker.findUniqueOrThrow({ where: { name } })).id;
  const asset = async (symbol: string) => (await db.asset.findFirstOrThrow({ where: { symbol, ownerId: null } })).id;

  await db.brokerAccount.deleteMany({ where: { userId: user.id } });
  const thndr = await db.brokerAccount.create({ data: { userId: user.id, brokerId: await broker("Thndr"), nickname: "Thndr main" } });
  const telda = await db.brokerAccount.create({ data: { userId: user.id, brokerId: await broker("Telda"), nickname: "Telda" } });

  const [COMI, TMGH, FWRY, MEYA, MM, GOLD] = await Promise.all(["COMI", "TMGH", "FWRY", "BLT-MEYA", "MM-FUND", "GOLD-FUND"].map(asset));
  const d = (s: string) => new Date(`${s}T12:00:00Z`);
  type Row = { a: string; type: TxType; date: string; amount?: number; asset?: string; qty?: number; price?: number; fees?: number };
  const rows: Row[] = [
    { a: thndr.id, type: "DEPOSIT", date: "2026-01-05", amount: 50000 },
    { a: thndr.id, type: "BUY", date: "2026-01-06", asset: COMI, qty: 200, price: 80, fees: 25 },
    { a: thndr.id, type: "BUY", date: "2026-01-06", asset: TMGH, qty: 300, price: 55, fees: 20 },
    { a: thndr.id, type: "DEPOSIT", date: "2026-04-01", amount: 20000 },
    { a: thndr.id, type: "BUY", date: "2026-04-02", asset: FWRY, qty: 1000, price: 12, fees: 15 },
    { a: thndr.id, type: "SELL", date: "2026-07-15", asset: TMGH, qty: 100, price: 68, fees: 10 },
    { a: thndr.id, type: "DIVIDEND", date: "2026-06-01", asset: COMI, amount: 600, fees: 60 },
    { a: telda.id, type: "DEPOSIT", date: "2026-03-01", amount: 30000 },
    { a: telda.id, type: "BUY", date: "2026-03-02", asset: MEYA, qty: 800, price: 25 },
    { a: telda.id, type: "BUY", date: "2026-03-02", asset: MM, qty: 50, price: 100 },
    { a: telda.id, type: "DEPOSIT", date: "2026-08-01", amount: 10000 },
    { a: telda.id, type: "BUY", date: "2026-08-02", asset: GOLD, qty: 400, price: 22 },
    { a: telda.id, type: "WITHDRAWAL", date: "2026-09-10", amount: 2000 },
  ];
  for (const r of rows) {
    const trade = r.type === "BUY" || r.type === "SELL";
    await db.transaction.create({
      data: {
        accountId: r.a,
        type: r.type,
        assetId: r.asset ?? null,
        quantity: trade ? r.qty : null,
        price: trade ? r.price : null,
        amount: trade ? r.qty! * r.price! : r.amount!,
        fees: r.fees ?? 0,
        date: d(r.date),
      },
    });
  }
  const prices: [string, string, number][] = [
    [COMI, "2026-05-01", 86], [COMI, "2026-09-01", 92], [COMI, "2026-11-20", 97.5],
    [TMGH, "2026-05-01", 61], [TMGH, "2026-11-20", 70.2],
    [FWRY, "2026-07-01", 11.2], [FWRY, "2026-11-20", 13.8],
    [MEYA, "2026-06-01", 26.4], [MEYA, "2026-11-20", 28.9],
    [MM, "2026-11-20", 108.3],
    [GOLD, "2026-11-20", 24.6],
  ];
  for (const [assetId, date, price] of prices)
    await db.price.upsert({ where: { assetId_date: { assetId, date: new Date(`${date}T00:00:00Z`) } }, update: { price }, create: { assetId, date: new Date(`${date}T00:00:00Z`), price } });
  console.log(`Demo data loaded for ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

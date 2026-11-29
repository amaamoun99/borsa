import { PrismaClient, type AssetType, type Prisma, type RiskLevel } from "@prisma/client";
import { SYSTEM_TEMPLATES } from "../src/lib/portfolio/allocation";
import { DEFAULT_RISK } from "../src/lib/portfolio/risk";

const db = new PrismaClient();

const BROKERS = [
  { name: "Thndr", country: "EG", color: "#7C3AED" },
  { name: "Telda", country: "EG", color: "#0F172A" },
  { name: "EFG Hermes One", country: "EG", color: "#1D4ED8" },
  { name: "Other", country: "EG", color: "#64748B" },
  { name: "Physical gold", country: "EG", color: "#B45309" },
  { name: "Currency savings", country: "EG", color: "#0D9488" },
];

const ASSETS: { symbol: string; name: string; type: AssetType; riskLevel?: RiskLevel }[] = [
  { symbol: "COMI", name: "Commercial International Bank (CIB)", type: "STOCK" },
  { symbol: "HRHO", name: "EFG Holding", type: "STOCK" },
  { symbol: "TMGH", name: "Talaat Moustafa Group", type: "STOCK" },
  { symbol: "FWRY", name: "Fawry", type: "STOCK" },
  { symbol: "ETEL", name: "Telecom Egypt", type: "STOCK" },
  { symbol: "EAST", name: "Eastern Company", type: "STOCK" },
  { symbol: "SWDY", name: "Elsewedy Electric", type: "STOCK" },
  { symbol: "ABUK", name: "Abu Qir Fertilizers", type: "STOCK" },
  { symbol: "ORAS", name: "Orascom Construction", type: "STOCK" },
  { symbol: "PHDC", name: "Palm Hills Developments", type: "STOCK" },
  { symbol: "MFPC", name: "Misr Fertilizers (MOPCO)", type: "STOCK" },
  { symbol: "JUFO", name: "Juhayna Food Industries", type: "STOCK" },
  { symbol: "EFIH", name: "e-finance", type: "STOCK" },
  { symbol: "CLHO", name: "Cleopatra Hospitals", type: "STOCK" },
  { symbol: "ESRS", name: "Ezz Steel", type: "STOCK" },
  { symbol: "BTFH", name: "Beltone Holding", type: "STOCK" },
  { symbol: "EMFD", name: "Emaar Misr", type: "STOCK" },
  { symbol: "ORHD", name: "Orascom Development Egypt", type: "STOCK" },
  // Equity funds track the stock market, so they carry high risk.
  { symbol: "BLT-MEYA", name: "Beltone Meya Meya Fund (EGX100)", type: "FUND", riskLevel: "HIGH" },
  { symbol: "BLT-B35", name: "Beltone B35 EGX35 LV Fund", type: "FUND", riskLevel: "HIGH" },
  { symbol: "TBILL", name: "Egyptian Treasury Bills", type: "FIXED_INCOME" },
  { symbol: "TBOND", name: "Egyptian Treasury Bonds", type: "FIXED_INCOME" },
  { symbol: "BANK-CD", name: "Bank certificate of deposit (CD)", type: "FIXED_INCOME" },
  { symbol: "FI-FUND", name: "Fixed Income Fund (generic)", type: "FIXED_INCOME" },
  { symbol: "SUKUK", name: "Sukuk / corporate bonds (generic)", type: "FIXED_INCOME", riskLevel: "MEDIUM" },
  { symbol: "MM-FUND", name: "Money Market Fund (generic)", type: "CASH_LIKE" },
  { symbol: "GOLD-24K", name: "Gold 24K (per gram)", type: "GOLD" },
  { symbol: "GOLD-21K", name: "Gold 21K (per gram)", type: "GOLD" },
  { symbol: "GOLD-18K", name: "Gold 18K (per gram)", type: "GOLD" },
  { symbol: "GOLD-FUND", name: "Gold Fund (generic)", type: "GOLD" },
];

async function main() {
  for (const b of BROKERS) {
    await db.broker.upsert({ where: { name: b.name }, update: {}, create: b });
  }
  for (const a of ASSETS) {
    const riskLevel = a.riskLevel ?? DEFAULT_RISK[a.type];
    const exists = await db.asset.findFirst({ where: { symbol: a.symbol, exchange: "EGX", ownerId: null } });
    if (exists) await db.asset.update({ where: { id: exists.id }, data: { name: a.name, type: a.type, riskLevel } });
    else await db.asset.create({ data: { ...a, riskLevel, exchange: "EGX" } });
  }
  for (const t of SYSTEM_TEMPLATES) {
    const exists = await db.allocationTemplate.findFirst({ where: { name: t.name, isSystem: true } });
    const data = { description: t.description, riskLevel: t.riskLevel, buckets: t.buckets as unknown as Prisma.InputJsonValue };
    if (exists) await db.allocationTemplate.update({ where: { id: exists.id }, data });
    else await db.allocationTemplate.create({ data: { ...data, name: t.name, isSystem: true } });
  }
  console.log(`Seeded ${BROKERS.length} brokers, ${ASSETS.length} assets, ${SYSTEM_TEMPLATES.length} templates.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

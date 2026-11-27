# Borsa — multi-broker portfolio tracker (Release 1 POC)

Track your investments across **Thndr, Telda** and other brokers in one place: net deposits vs current value, P&L, XIRR, charts, and a **target allocation** (e.g. 50 / 30 / 20) with drift alerts and deposit/rebalance calculators.

- **Starter flow** (`/onboarding`): new users pick a risk profile and their brokers, enter deposits/withdrawals/cash and current holdings, and choose a split template. It all becomes opening transactions; an *Adjustment* reconciles cash to the real balance.
- **Asset types:** stocks, funds, **fixed income** (T-bills, bonds, certificates, fixed income funds), gold, money market/cash.
- **Risk levels:** every asset is Low / Medium / High (defaults: stocks high, funds and gold medium, fixed income and cash low; custom assets are editable). The dashboard shows the portfolio's risk mix against the user's profile.

## Run it (Docker)

```bash
docker compose up -d --build
```

Open http://localhost:3000 and create an account. On startup the web container applies migrations and seeds brokers, common EGX assets, Beltone funds and allocation templates.

Set real secrets for anything beyond your own machine:

```bash
AUTH_SECRET=$(openssl rand -hex 32) POSTGRES_PASSWORD=... docker compose up -d --build
```

Data lives in the `pgdata` volume, so it survives `docker compose down` (but not `down -v`).

## Develop locally

```bash
docker compose up -d db        # Postgres only
cp .env.example .env
npm install
npx prisma migrate dev
npm run db:seed
npm run dev                    # http://localhost:3000
npm test                       # portfolio + allocation engine tests
```

**Demo data:** register a throwaway account (e.g. `demo@borsa.test`), then run `npx tsx prisma/demo.ts demo@borsa.test`. It replaces that account's brokers with illustrative Thndr and Telda transactions and prices. The numbers are made up, so don't run it on your real account.

## How it works

| Piece | Where |
|---|---|
| Data model (users, broker accounts, assets, transactions, prices, allocation plans/templates) | `prisma/schema.prisma` |
| Portfolio math: weighted-average cost, realised/unrealised P&L, net deposits, XIRR, value history | `src/lib/portfolio/engine.ts` |
| Allocation math: bucket weights, drift, deposit split, rebalance | `src/lib/portfolio/allocation.ts` |
| Price provider interface (manual now, live EGX feed later) | `src/lib/prices/provider.ts` |
| Pages | `src/app/(app)/*` |

**Transaction rules**
- *Deposit / Withdrawal* move cash into or out of a broker and drive **net deposits**.
- *Buy / Sell*: quantity × price + fees. For funds you can enter the amount + NAV and units are calculated.
- *Dividend*: gross amount, with tax withheld entered as fees.
- Holdings with no manual price are valued at their last trade price.

**Current value** = holdings at the latest price + broker cash. **Total return** = current value − net deposits.

## Not in release 1
Live EGX quotes (needs a licensed data source), CSV import of broker statements, FX conversion between EGP/USD accounts, more brokers/countries, public hosting.

> Allocation templates are generic educational presets, not investment advice.

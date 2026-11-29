# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Borsa is a multi-broker portfolio tracker POC (Egyptian market: Thndr, Telda, EGX stocks, EGP). Next.js 15 App Router + React 19, Prisma 6 on Postgres, Tailwind 4, Recharts, Vitest. See README.md for the Docker and Vercel + Supabase deployment details.

## Commands

```bash
docker compose up -d db            # Postgres only, for local dev (cp .env.example .env first)
npm run dev                        # Next dev server (.claude/launch.json runs it on port 3001)
npm run build                      # production build (output: "standalone")
npm run lint                       # eslint (next config)
npm test                           # vitest run; tests live in tests/**/*.test.ts
npx vitest run tests/portfolio/engine.test.ts      # single file
npx vitest run -t "weighted average"               # single test by name
npm run db:migrate                 # prisma migrate dev (creates a migration from schema changes)
npm run db:seed                    # seeds brokers, EGX assets, Beltone funds, system allocation templates
npx tsx prisma/demo.ts <email>     # replaces that user's brokers with fake demo data
```

`postinstall` runs `prisma generate`. The Docker entrypoint runs `prisma migrate deploy` and the seed on every start, so the seed must stay idempotent. Prisma uses `DATABASE_URL` (pooled) for queries and `DIRECT_URL` for migrations.

## Architecture

**Pure math vs. DB loading.** `src/lib/portfolio/` is split into pure, DB-free modules that are unit-tested (`engine.ts`, `allocation.ts`, `risk.ts`, `strategy.ts`, `types.ts`) and `server-only` loaders that hit Prisma (`load.ts`, `plan.ts`, `templates.ts`). Keep new calculation logic in the pure modules with tests, and keep the loaders thin. `types.ts` mirrors the Prisma enums as plain string unions so the pure modules and tests don't depend on `@prisma/client`.

**Data flow for a page.** Server components in `src/app/(app)/*` call `requireUser()` (`src/lib/auth.ts`), then `loadPortfolio(userId, { accountId? })` (`load.ts`), which pulls the user's broker accounts, transactions, assets, prices and per-user stock strategies, converts Prisma `Decimal`s to numbers into `TxInput[]`, and returns `summarize()` + `buildHistory()` results from the engine. Helpers in `load.ts` (`perAccount`, `mergedHoldings`, `strategyBreakdown`) and `plan.ts` (`valuedItems`, `toBucketDefs` → `computeAllocation`) derive the views.

**Portfolio engine (`engine.ts`).** Everything is derived from the transaction ledger; there are no stored balances. Weighted-average cost positions, realised/unrealised P&L, broker cash, net deposits, XIRR and daily value history. Transaction semantics are documented on `TxInput` in `types.ts`. Notably: `ADJUSTMENT` is a signed cash correction that changes cash but **not** net deposits; dividends' `fees` are withheld tax. `PriceBook` falls back to the last trade price when an asset has no manual price. Current value = holdings at latest price + broker cash.

**Allocation (`allocation.ts`).** A user's active `AllocationPlan` has buckets with target percents. `bucketFor` assigns each valued item with this precedence: explicit asset assignment (`BucketAssignment`) → stock strategy (FUNDAMENTAL/TECHNICAL, stored per user in `UserAsset`) → asset type. Broker cash (`assetId: null`) is in the total but in no bucket (`AllocationState.cash`), so it never mixes with fixed income or money market funds. Also provides drift, `splitDeposit`, `rebalanceDeltas`, and `SYSTEM_TEMPLATES` (seeded into `AllocationTemplate` with `isSystem`).

**Transfers** between brokers are two rows (`TRANSFER_OUT`, `TRANSFER_IN`) sharing a `transferId`. They move units and cost basis, no cash; the cost counts as net deposits moving between the accounts. `resolveTransfers` recomputes that cost and must run on the full ledger before filtering by account. Delete both legs together.

**Cash corrections.** The Adjustment form asks whether the money counts in net deposits; if it does, `toTxData` saves it as a `DEPOSIT`/`WITHDRAWAL` instead (also when editing an old adjustment).

**Own savings** are physical gold (`/gold`) and foreign currency (`/currency`, asset type `CURRENCY`, priced as EGP per unit). Each lives in an account under a pseudo-broker (`OWN_BROKERS` in `savings.ts`); `src/lib/own-savings.ts` writes them, also from the setup guide. A purchase is a `DEPOSIT` + `BUY` (masna3ia in `fees`), a sale a `SELL` + `WITHDRAWAL`, each pair sharing a `transferId` so they delete together. Exclude `OWN_BROKERS` from broker pickers, the cash wallet and the generic transaction form. Gold at ordinary brokers is "virtual" gold.

**IPOs** (`/ipo`, `actions/ipo.ts`, model `IpoSubscription`): subscribing writes a `BUY` of the requested shares at the offer price with `transferId` = subscription id; allocation shrinks that buy (refund returns to cash), or deletes it and books any fee. Pending shares can't be sold or transferred. `IPO` is also a stock strategy.

**Ledger validation.** `validateLedger` (`engine.ts`) requires every broker account to end each day with cash ≥ 0 and no short positions (checked per day, so same-day buy/sell in either entry order passes; same-day replay order is inflows → BUY → SELL → outflows). `checkLedgerChange` (`ledger-check.ts`) runs it on add/edit/delete of a transaction and only blocks changes that create or worsen a problem, so legacy out-of-balance data stays editable. The transaction form shows live cash/share hints from `loadBalances`.

**Mutations** are server actions in `src/app/actions/` (`auth.ts`, `data.ts`, `onboarding.ts`): zod-validate `FormData`, call `requireUser()`, scope every query by `userId` (e.g. `deleteMany({ where: { id, userId } })`), then `revalidatePath("/", "layout")`. Forms use the `FormState` (`{ error?, ok? }`) return shape with `useActionState`.

**Onboarding** (`/onboarding`, `onboarding.ts`) turns the wizard's inputs (brokers, deposits/withdrawals, cash, current holdings) into ordinary opening transactions, adding an `ADJUSTMENT` to reconcile cash to the real broker balance.

**Auth** is custom: bcrypt passwords, an HS256 JWT in the `borsa_session` cookie (`src/lib/session.ts`, uses `jose`, so it runs in the edge middleware). `src/middleware.ts` redirects unauthenticated users to `/login` for everything except `/login` and `/register`. Requires `AUTH_SECRET`; `INSECURE_COOKIES=true` allows non-HTTPS cookies in production mode (local Docker).

**Data model notes (`prisma/schema.prisma`).**
- `Asset.ownerId` null = shared reference asset (seeded); non-null = user-created custom asset. Uniqueness is `(symbol, exchange, ownerId)`. Only custom assets have editable risk level.
- `UserAsset` holds per-user settings for any asset: `strategy`, plus `type`/`riskLevel` overrides for shared assets (null = use the asset's own value). `loadPortfolio` and `loadUserAssets` (`assets.ts`) apply them, so always load assets through those, not `db.asset` directly. Custom assets are edited in place; shared ones only via overrides.
- `Price` rows are not user-scoped: manual prices are shared across users.
- Supabase RLS is enabled with no policies (migration `enable_rls`); the app connects as table owner. New tables need RLS enabled in their migration too.

**Prices** go through the `PriceProvider` interface in `src/lib/prices/provider.ts`; only `ManualProvider` works. Live EGX quotes are out of scope for release 1.

**Path alias:** `@/*` → `src/*` (also resolved in Vitest via `vite-tsconfig-paths`).

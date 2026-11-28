-- Turn on row-level security for every table, with no policies.
--
-- Why: Supabase exposes the `public` schema through its auto-generated Data API
-- (PostgREST). With RLS on and no policies, that API can read and write nothing.
-- The app is unaffected: Prisma connects as the role that owns these tables
-- (`postgres` on Supabase, `borsa` locally), and table owners bypass RLS.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Broker" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BrokerAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Asset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Transaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Price" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AllocationPlan" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AllocationBucket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BucketAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AllocationTemplate" ENABLE ROW LEVEL SECURITY;
-- Prisma's bookkeeping table (absent in Prisma's temporary shadow database, hence the guard).
DO $$
BEGIN
  IF to_regclass('public."_prisma_migrations"') IS NOT NULL THEN
    ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

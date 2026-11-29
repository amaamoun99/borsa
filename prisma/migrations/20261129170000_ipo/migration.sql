ALTER TYPE "Strategy" ADD VALUE 'IPO';

CREATE TABLE "IpoSubscription" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "requestedQty" DECIMAL(20,6) NOT NULL,
    "offerPrice" DECIMAL(20,6) NOT NULL,
    "fees" DECIMAL(20,6) NOT NULL DEFAULT 0,
    "date" TIMESTAMP(3) NOT NULL,
    "allocatedQty" DECIMAL(20,6),
    "listingDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IpoSubscription_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IpoSubscription_accountId_idx" ON "IpoSubscription"("accountId");

ALTER TABLE "IpoSubscription" ADD CONSTRAINT "IpoSubscription_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "BrokerAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IpoSubscription" ADD CONSTRAINT "IpoSubscription_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IpoSubscription" ENABLE ROW LEVEL SECURITY;

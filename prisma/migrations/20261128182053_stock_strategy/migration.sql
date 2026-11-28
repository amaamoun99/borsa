-- CreateEnum
CREATE TYPE "Strategy" AS ENUM ('FUNDAMENTAL', 'TECHNICAL');

-- AlterTable
ALTER TABLE "AllocationBucket" ADD COLUMN     "strategies" "Strategy"[];

-- CreateTable
CREATE TABLE "UserAsset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "strategy" "Strategy",

    CONSTRAINT "UserAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserAsset_userId_assetId_key" ON "UserAsset"("userId", "assetId");

-- AddForeignKey
ALTER TABLE "UserAsset" ADD CONSTRAINT "UserAsset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAsset" ADD CONSTRAINT "UserAsset_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep Supabase's auto-generated Data API locked out of the new table too.
ALTER TABLE "UserAsset" ENABLE ROW LEVEL SECURITY;

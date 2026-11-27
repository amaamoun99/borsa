-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- AlterEnum
ALTER TYPE "AssetType" ADD VALUE 'FIXED_INCOME';

-- AlterEnum
ALTER TYPE "TxType" ADD VALUE 'ADJUSTMENT';

-- AlterTable
ALTER TABLE "AllocationTemplate" ADD COLUMN     "riskLevel" "RiskLevel";

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "riskLevel" "RiskLevel" NOT NULL DEFAULT 'MEDIUM';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "onboardedAt" TIMESTAMP(3),
ADD COLUMN     "riskProfile" "RiskLevel";

-- Existing users already set up their accounts: skip the starter flow for them.
UPDATE "User" SET "onboardedAt" = NOW() WHERE "onboardedAt" IS NULL;

-- Sensible default risk per asset type for existing assets.
UPDATE "Asset" SET "riskLevel" = 'HIGH' WHERE "type" = 'STOCK';
UPDATE "Asset" SET "riskLevel" = 'LOW' WHERE "type" = 'CASH_LIKE';

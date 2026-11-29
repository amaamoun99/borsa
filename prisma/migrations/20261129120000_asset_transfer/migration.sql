ALTER TYPE "TxType" ADD VALUE 'TRANSFER_IN';
ALTER TYPE "TxType" ADD VALUE 'TRANSFER_OUT';

ALTER TABLE "Transaction" ADD COLUMN "transferId" TEXT;
CREATE INDEX "Transaction_transferId_idx" ON "Transaction"("transferId");

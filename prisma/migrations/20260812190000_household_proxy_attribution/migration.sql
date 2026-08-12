-- AlterTable Transaction: add attribution (nullable first for backfill)
ALTER TABLE "Transaction" ADD COLUMN "createdByUserId" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "updatedByUserId" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "createdViaProxy" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Transaction" SET "createdByUserId" = "userId", "updatedByUserId" = "userId", "createdViaProxy" = false;

ALTER TABLE "Transaction" ALTER COLUMN "createdByUserId" SET NOT NULL;
ALTER TABLE "Transaction" ALTER COLUMN "updatedByUserId" SET NOT NULL;

-- AlterTable RecurringDefinition
ALTER TABLE "RecurringDefinition" ADD COLUMN "createdByUserId" TEXT;
ALTER TABLE "RecurringDefinition" ADD COLUMN "updatedByUserId" TEXT;

UPDATE "RecurringDefinition" SET "createdByUserId" = "userId", "updatedByUserId" = "userId";

ALTER TABLE "RecurringDefinition" ALTER COLUMN "createdByUserId" SET NOT NULL;
ALTER TABLE "RecurringDefinition" ALTER COLUMN "updatedByUserId" SET NOT NULL;

-- Indexes
CREATE INDEX "Transaction_createdByUserId_idx" ON "Transaction"("createdByUserId");
CREATE INDEX "Transaction_updatedByUserId_idx" ON "Transaction"("updatedByUserId");
CREATE INDEX "RecurringDefinition_createdByUserId_idx" ON "RecurringDefinition"("createdByUserId");
CREATE INDEX "RecurringDefinition_updatedByUserId_idx" ON "RecurringDefinition"("updatedByUserId");

-- ForeignKeys
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringDefinition" ADD CONSTRAINT "RecurringDefinition_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringDefinition" ADD CONSTRAINT "RecurringDefinition_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

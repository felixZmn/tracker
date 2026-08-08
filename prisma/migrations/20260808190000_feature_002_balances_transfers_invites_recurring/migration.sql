-- CreateEnum
CREATE TYPE "EmailDeliveryStatus" AS ENUM ('pending', 'sent', 'failed', 'logged');

-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'transfer';

-- AlterTable Account
ALTER TABLE "Account" ADD COLUMN "openingBalanceMinor" BIGINT NOT NULL DEFAULT 0;

-- AlterTable Transaction
ALTER TABLE "Transaction" ADD COLUMN "transferToAccountId" TEXT;
ALTER TABLE "Transaction" ALTER COLUMN "categoryId" DROP NOT NULL;

-- HouseholdInvite: add columns, backfill, then tighten
ALTER TABLE "HouseholdInvite" ADD COLUMN "emailLastError" TEXT;
ALTER TABLE "HouseholdInvite" ADD COLUMN "emailLastStatus" "EmailDeliveryStatus" NOT NULL DEFAULT 'pending';
ALTER TABLE "HouseholdInvite" ADD COLUMN "expiresAt" TIMESTAMP(3);
ALTER TABLE "HouseholdInvite" ADD COLUMN "inviteeEmail" TEXT;
ALTER TABLE "HouseholdInvite" ADD COLUMN "tokenHash" TEXT;
ALTER TABLE "HouseholdInvite" ALTER COLUMN "inviteeUserId" DROP NOT NULL;

-- Backfill inviteeEmail from invitee user
UPDATE "HouseholdInvite" AS hi
SET "inviteeEmail" = lower(u.email)
FROM "User" AS u
WHERE hi."inviteeUserId" = u.id
  AND u.email IS NOT NULL
  AND hi."inviteeEmail" IS NULL;

-- Cancel pending invites that cannot be backfilled
UPDATE "HouseholdInvite"
SET status = 'cancelled',
    "respondedAt" = COALESCE("respondedAt", CURRENT_TIMESTAMP)
WHERE "inviteeEmail" IS NULL
  AND status = 'pending';

-- Placeholder email for historical non-pending rows without email (should be rare)
UPDATE "HouseholdInvite"
SET "inviteeEmail" = 'unknown@invalid.local'
WHERE "inviteeEmail" IS NULL;

ALTER TABLE "HouseholdInvite" ALTER COLUMN "inviteeEmail" SET NOT NULL;

-- CreateTable RecurringDefinition
CREATE TABLE "RecurringDefinition" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CategoryKind" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "amountMinor" BIGINT NOT NULL,
    "currency" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "householdId" TEXT,
    "splitOverride" JSONB,
    "dayOfMonth" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecurringDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable RecurringOccurrence
CREATE TABLE "RecurringOccurrence" (
    "id" TEXT NOT NULL,
    "definitionId" TEXT NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecurringOccurrence_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RecurringDefinition_userId_active_idx" ON "RecurringDefinition"("userId", "active");
CREATE INDEX "RecurringDefinition_householdId_idx" ON "RecurringDefinition"("householdId");
CREATE UNIQUE INDEX "RecurringOccurrence_transactionId_key" ON "RecurringOccurrence"("transactionId");
CREATE INDEX "RecurringOccurrence_yearMonth_idx" ON "RecurringOccurrence"("yearMonth");
CREATE UNIQUE INDEX "RecurringOccurrence_definitionId_yearMonth_key" ON "RecurringOccurrence"("definitionId", "yearMonth");
CREATE UNIQUE INDEX "HouseholdInvite_tokenHash_key" ON "HouseholdInvite"("tokenHash");
CREATE INDEX "HouseholdInvite_inviteeEmail_status_idx" ON "HouseholdInvite"("inviteeEmail", "status");
CREATE INDEX "Transaction_transferToAccountId_idx" ON "Transaction"("transferToAccountId");

ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_transferToAccountId_fkey" FOREIGN KEY ("transferToAccountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringDefinition" ADD CONSTRAINT "RecurringDefinition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecurringDefinition" ADD CONSTRAINT "RecurringDefinition_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringDefinition" ADD CONSTRAINT "RecurringDefinition_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecurringDefinition" ADD CONSTRAINT "RecurringDefinition_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RecurringOccurrence" ADD CONSTRAINT "RecurringOccurrence_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "RecurringDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecurringOccurrence" ADD CONSTRAINT "RecurringOccurrence_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

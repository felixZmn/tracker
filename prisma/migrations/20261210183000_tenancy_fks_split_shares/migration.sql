-- Composite ownership uniqueness for accounts and categories.
CREATE UNIQUE INDEX "Account_id_userId_key" ON "Account"("id", "userId");
CREATE UNIQUE INDEX "Category_id_userId_key" ON "Category"("id", "userId");

-- Amount magnitude bounds (aligned with API 16-digit limit).
ALTER TABLE "Transaction"
  ADD CONSTRAINT "transaction_amount_minor_bounds"
  CHECK ("amountMinor" BETWEEN -9999999999999999 AND 9999999999999999);

ALTER TABLE "SettlementTransfer"
  ADD CONSTRAINT "settlement_transfer_amount_minor_bounds"
  CHECK ("amountMinor" BETWEEN 0 AND 9999999999999999);

ALTER TABLE "Account"
  ADD CONSTRAINT "account_opening_balance_bounds"
  CHECK ("openingBalanceMinor" BETWEEN -9999999999999999 AND 9999999999999999);

ALTER TABLE "RecurringDefinition"
  ADD CONSTRAINT "recurring_amount_minor_bounds"
  CHECK ("amountMinor" BETWEEN 0 AND 9999999999999999);

-- Replace simple ownership FKs with composite FKs (NOT VALID → VALIDATE).
ALTER TABLE "Transaction" DROP CONSTRAINT IF EXISTS "Transaction_accountId_fkey";
ALTER TABLE "Transaction" DROP CONSTRAINT IF EXISTS "Transaction_categoryId_fkey";
ALTER TABLE "Transaction" DROP CONSTRAINT IF EXISTS "Transaction_transferToAccountId_fkey";

ALTER TABLE "Transaction"
  ADD CONSTRAINT "Transaction_account_owner_fkey"
  FOREIGN KEY ("accountId", "userId") REFERENCES "Account"("id", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE
  NOT VALID;

ALTER TABLE "Transaction"
  ADD CONSTRAINT "Transaction_category_owner_fkey"
  FOREIGN KEY ("categoryId", "userId") REFERENCES "Category"("id", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE
  NOT VALID;

ALTER TABLE "Transaction"
  ADD CONSTRAINT "Transaction_transfer_to_owner_fkey"
  FOREIGN KEY ("transferToAccountId", "userId") REFERENCES "Account"("id", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE
  NOT VALID;

ALTER TABLE "Transaction" VALIDATE CONSTRAINT "Transaction_account_owner_fkey";
ALTER TABLE "Transaction" VALIDATE CONSTRAINT "Transaction_category_owner_fkey";
ALTER TABLE "Transaction" VALIDATE CONSTRAINT "Transaction_transfer_to_owner_fkey";

ALTER TABLE "RecurringDefinition" DROP CONSTRAINT IF EXISTS "RecurringDefinition_accountId_fkey";
ALTER TABLE "RecurringDefinition" DROP CONSTRAINT IF EXISTS "RecurringDefinition_categoryId_fkey";
ALTER TABLE "RecurringDefinition" DROP CONSTRAINT IF EXISTS "RecurringDefinition_transferToAccountId_fkey";

ALTER TABLE "RecurringDefinition"
  ADD CONSTRAINT "RecurringDefinition_account_owner_fkey"
  FOREIGN KEY ("accountId", "userId") REFERENCES "Account"("id", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE
  NOT VALID;

ALTER TABLE "RecurringDefinition"
  ADD CONSTRAINT "RecurringDefinition_category_owner_fkey"
  FOREIGN KEY ("categoryId", "userId") REFERENCES "Category"("id", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE
  NOT VALID;

ALTER TABLE "RecurringDefinition"
  ADD CONSTRAINT "RecurringDefinition_transfer_to_owner_fkey"
  FOREIGN KEY ("transferToAccountId", "userId") REFERENCES "Account"("id", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE
  NOT VALID;

ALTER TABLE "RecurringDefinition" VALIDATE CONSTRAINT "RecurringDefinition_account_owner_fkey";
ALTER TABLE "RecurringDefinition" VALIDATE CONSTRAINT "RecurringDefinition_category_owner_fkey";
ALTER TABLE "RecurringDefinition" VALIDATE CONSTRAINT "RecurringDefinition_transfer_to_owner_fkey";

-- Normalized split override shares (dual-written with JSON for now).
CREATE TABLE "TransactionSplitShare" (
    "transactionId" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "shareBps" INTEGER NOT NULL,
    CONSTRAINT "TransactionSplitShare_pkey" PRIMARY KEY ("transactionId","userId"),
    CONSTRAINT "TransactionSplitShare_shareBps_bounds" CHECK ("shareBps" BETWEEN 0 AND 10000)
);

CREATE TABLE "RecurringDefinitionSplitShare" (
    "definitionId" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "shareBps" INTEGER NOT NULL,
    CONSTRAINT "RecurringDefinitionSplitShare_pkey" PRIMARY KEY ("definitionId","userId"),
    CONSTRAINT "RecurringDefinitionSplitShare_shareBps_bounds" CHECK ("shareBps" BETWEEN 0 AND 10000)
);

CREATE INDEX "TransactionSplitShare_householdId_userId_idx" ON "TransactionSplitShare"("householdId", "userId");
CREATE INDEX "RecurringDefinitionSplitShare_householdId_userId_idx" ON "RecurringDefinitionSplitShare"("householdId", "userId");

ALTER TABLE "TransactionSplitShare"
  ADD CONSTRAINT "TransactionSplitShare_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TransactionSplitShare"
  ADD CONSTRAINT "TransactionSplitShare_membership_fkey"
  FOREIGN KEY ("householdId", "userId") REFERENCES "HouseholdMembership"("householdId", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RecurringDefinitionSplitShare"
  ADD CONSTRAINT "RecurringDefinitionSplitShare_definitionId_fkey"
  FOREIGN KEY ("definitionId") REFERENCES "RecurringDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RecurringDefinitionSplitShare"
  ADD CONSTRAINT "RecurringDefinitionSplitShare_membership_fkey"
  FOREIGN KEY ("householdId", "userId") REFERENCES "HouseholdMembership"("householdId", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill from existing JSON overrides (active memberships only).
INSERT INTO "TransactionSplitShare" ("transactionId", "householdId", "userId", "shareBps")
SELECT t.id, t."householdId", (e->>'userId'), (e->>'shareBps')::int
FROM "Transaction" t
CROSS JOIN LATERAL jsonb_array_elements(t."splitOverride") e
WHERE t."householdId" IS NOT NULL
  AND t."splitOverride" IS NOT NULL
  AND jsonb_typeof(t."splitOverride") = 'array'
  AND EXISTS (
    SELECT 1 FROM "HouseholdMembership" m
    WHERE m."householdId" = t."householdId" AND m."userId" = (e->>'userId')
  )
ON CONFLICT DO NOTHING;

INSERT INTO "RecurringDefinitionSplitShare" ("definitionId", "householdId", "userId", "shareBps")
SELECT d.id, d."householdId", (e->>'userId'), (e->>'shareBps')::int
FROM "RecurringDefinition" d
CROSS JOIN LATERAL jsonb_array_elements(d."splitOverride") e
WHERE d."householdId" IS NOT NULL
  AND d."splitOverride" IS NOT NULL
  AND jsonb_typeof(d."splitOverride") = 'array'
  AND EXISTS (
    SELECT 1 FROM "HouseholdMembership" m
    WHERE m."householdId" = d."householdId" AND m."userId" = (e->>'userId')
  )
ON CONFLICT DO NOTHING;

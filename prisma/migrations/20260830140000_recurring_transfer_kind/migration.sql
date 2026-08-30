-- CreateEnum
CREATE TYPE "RecurringDefinitionKind" AS ENUM ('income', 'expense', 'transfer');

-- AlterTable
ALTER TABLE "RecurringDefinition" ALTER COLUMN "categoryId" DROP NOT NULL;
ALTER TABLE "RecurringDefinition" ADD COLUMN "transferToAccountId" TEXT;

-- Migrate kind column to new enum
ALTER TABLE "RecurringDefinition"
  ALTER COLUMN "kind" TYPE "RecurringDefinitionKind"
  USING ("kind"::text::"RecurringDefinitionKind");

-- AddForeignKey
ALTER TABLE "RecurringDefinition" ADD CONSTRAINT "RecurringDefinition_transferToAccountId_fkey" FOREIGN KEY ("transferToAccountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

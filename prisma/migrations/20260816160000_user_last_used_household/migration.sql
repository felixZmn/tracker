-- AlterTable
ALTER TABLE "User" ADD COLUMN "lastUsedHouseholdId" TEXT;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_lastUsedHouseholdId_fkey" FOREIGN KEY ("lastUsedHouseholdId") REFERENCES "Household"("id") ON DELETE SET NULL ON UPDATE CASCADE;

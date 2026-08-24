-- AlterTable
ALTER TABLE "User" ADD COLUMN "defaultCategoriesProvisionedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Category" ADD COLUMN "helpText" TEXT;

-- Partial unique: one active category per userId + name + kind
CREATE UNIQUE INDEX "Category_userId_name_kind_active_key" ON "Category" ("userId", "name", "kind") WHERE "archivedAt" IS NULL;

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { upsertUserOnLogin } from "@/src/server/services/user-service";
import { setUserCurrency } from "@/src/server/services/currency-service";
import { createAccount } from "@/src/server/services/account-service";
import { createCategory, ensureStarterCategories } from "@/src/server/services/category-service";
import { STARTER_CATEGORIES } from "@/src/server/domain/default-categories";
import { cleanupUser } from "../integration/helpers";

const hasDb = !!process.env.DATABASE_URL;

async function bareUser(suffix: string) {
  const user = await upsertUserOnLogin({
    oidcSubject: `test-issuer|ensure-${suffix}-${Date.now()}-${Math.random()}`,
    email: `ensure-${suffix}@example.com`,
    displayName: `Ensure ${suffix}`,
  });
  await setUserCurrency(user.id, "EUR");
  const refreshed = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const account = await createAccount(refreshed.id, { name: "Checking", isDefault: true });
  return { user: refreshed, account };
}

describe.skipIf(!hasDb)("ensureStarterCategories", () => {
  const ids: string[] = [];

  afterAll(async () => {
    for (const id of ids) {
      await cleanupUser(id);
    }
  });

  it("seeds 18 when flag null and zero category rows", async () => {
    const { user } = await bareUser("empty");
    ids.push(user.id);
    await ensureStarterCategories(user.id);
    const cats = await prisma.category.findMany({ where: { userId: user.id } });
    expect(cats).toHaveLength(18);
    const refreshed = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(refreshed.defaultCategoriesProvisionedAt).not.toBeNull();
  });

  it("sets flag only when categories already exist", async () => {
    const { user } = await bareUser("existing");
    ids.push(user.id);
    await createCategory(user.id, { name: "Custom", kind: "expense" });
    await ensureStarterCategories(user.id);
    const cats = await prisma.category.findMany({ where: { userId: user.id } });
    expect(cats).toHaveLength(1);
    expect(cats[0]!.name).toBe("Custom");
    const refreshed = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(refreshed.defaultCategoriesProvisionedAt).not.toBeNull();
  });

  it("does not re-seed when flag set even if active list is empty", async () => {
    const { user } = await bareUser("empty-choice");
    ids.push(user.id);
    await ensureStarterCategories(user.id);
    await prisma.category.updateMany({
      where: { userId: user.id },
      data: { archivedAt: new Date() },
    });
    await ensureStarterCategories(user.id);
    const active = await prisma.category.count({
      where: { userId: user.id, archivedAt: null },
    });
    expect(active).toBe(0);
    const total = await prisma.category.count({ where: { userId: user.id } });
    expect(total).toBe(STARTER_CATEGORIES.length);
  });
});

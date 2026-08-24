import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { upsertUserOnLogin } from "@/src/server/services/user-service";
import { setUserCurrency } from "@/src/server/services/currency-service";
import { createAccount } from "@/src/server/services/account-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import {
  createCategory,
  ensureStarterCategories,
  listCategories,
  updateCategory,
} from "@/src/server/services/category-service";
import { STARTER_CATEGORY_NAMES } from "@/src/server/domain/default-categories";
import { GET as getCategories } from "@/app/api/v1/categories/route";
import { auth } from "@/src/server/auth/auth";
import { cleanupUser } from "./helpers";

vi.mock("@/src/server/auth/auth", () => ({
  auth: vi.fn(),
}));

const hasDb = !!process.env.DATABASE_URL;

async function bareUser(suffix: string) {
  const user = await upsertUserOnLogin({
    oidcSubject: `test-issuer|defcat-${suffix}-${Date.now()}-${Math.random()}`,
    email: `defcat-${suffix}@example.com`,
    displayName: `DefCat ${suffix}`,
  });
  await setUserCurrency(user.id, "EUR");
  const refreshed = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const account = await createAccount(refreshed.id, {
    name: "Checking",
    isDefault: true,
  });
  return { user: refreshed, account };
}

describe.skipIf(!hasDb)("default categories integration", () => {
  const ids: string[] = [];

  afterAll(async () => {
    for (const id of ids) {
      await cleanupUser(id);
    }
  });

  it("seeds 18 on first list, stays at 18, and supports expense with starter (SC-002)", async () => {
    const { user, account } = await bareUser("new");
    ids.push(user.id);

    const first = await listCategories(user.id);
    expect(first.map((c) => c.name).sort()).toEqual([...STARTER_CATEGORY_NAMES].sort());
    expect(first).toHaveLength(18);

    const second = await listCategories(user.id);
    expect(second).toHaveLength(18);

    const groceries = first.find((c) => c.name === "Groceries")!;
    const tx = await createTransaction(user.id, {
      type: "expense",
      title: "Milk",
      amountMinor: "350",
      accountId: account.id,
      categoryId: groceries.id,
      effectiveAt: "2026-08-20T12:00:00.000Z",
    });
    expect(tx.categoryId).toBe(groceries.id);
  });

  it("denies listing another user's categories via scoped queries", async () => {
    const a = await bareUser("iso-a");
    const b = await bareUser("iso-b");
    ids.push(a.user.id, b.user.id);
    await listCategories(a.user.id);
    await listCategories(b.user.id);
    const aCats = await listCategories(a.user.id);
    const bIds = new Set((await listCategories(b.user.id)).map((c) => c.id));
    expect(aCats.every((c) => !bIds.has(c.id))).toBe(true);
  });

  it("returns 401 for unauthenticated GET /api/v1/categories", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    const res = await getCategories();
    expect(res.status).toBe(401);
  });

  it("does not create duplicate actives under concurrent ensure", async () => {
    const { user } = await bareUser("race");
    ids.push(user.id);
    await Promise.all([
      ensureStarterCategories(user.id),
      ensureStarterCategories(user.id),
      ensureStarterCategories(user.id),
    ]);
    const cats = await prisma.category.findMany({
      where: { userId: user.id, archivedAt: null },
    });
    expect(cats).toHaveLength(18);
    const keys = cats.map((c) => `${c.kind}:${c.name}`);
    expect(new Set(keys).size).toBe(18);
  });

  it("supports helpText create/patch/clear and soft-archive", async () => {
    const { user } = await bareUser("help");
    ids.push(user.id);
    await listCategories(user.id);

    const created = await createCategory(user.id, {
      name: "Homelab",
      kind: "expense",
      helpText: "Self-hosted projects",
    });
    expect(created.helpText).toBe("Self-hosted projects");

    const renamed = await updateCategory(user.id, created.id, {
      name: "Lab gear",
      helpText: null,
    });
    expect(renamed.name).toBe("Lab gear");
    expect(renamed.helpText).toBeNull();

    const subscriptions = (await listCategories(user.id)).find(
      (c) => c.name === "Subscriptions",
    )!;
    expect(subscriptions.helpText).toBeTruthy();

    await updateCategory(user.id, subscriptions.id, { archived: true });
    const after = await listCategories(user.id);
    expect(after.some((c) => c.id === subscriptions.id)).toBe(false);
  });

  it("denies updateCategory for another user", async () => {
    const a = await bareUser("patch-a");
    const b = await bareUser("patch-b");
    ids.push(a.user.id, b.user.id);
    const [cat] = await listCategories(a.user.id);
    await expect(
      updateCategory(b.user.id, cat!.id, { name: "Stolen" }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("flag-only for existing categories and no re-seed after archive-all", async () => {
    const { user } = await bareUser("backfill");
    ids.push(user.id);
    await createCategory(user.id, { name: "OnlyMine", kind: "expense" });
    await ensureStarterCategories(user.id);
    let cats = await prisma.category.findMany({ where: { userId: user.id } });
    expect(cats).toHaveLength(1);

    const empty = await bareUser("archive-all");
    ids.push(empty.user.id);
    await listCategories(empty.user.id);
    await prisma.category.updateMany({
      where: { userId: empty.user.id },
      data: { archivedAt: new Date() },
    });
    await ensureStarterCategories(empty.user.id);
    cats = await prisma.category.findMany({
      where: { userId: empty.user.id, archivedAt: null },
    });
    expect(cats).toHaveLength(0);
  });
});

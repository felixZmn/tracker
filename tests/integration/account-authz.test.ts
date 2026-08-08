import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listAccounts, getAccountForUser } from "@/src/server/services/account-service";
import { ServiceError } from "@/src/server/api/service-error";
import { cleanupUser, createTestUser } from "./helpers";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("account authz", () => {
  let userA: Awaited<ReturnType<typeof createTestUser>>;
  let userB: Awaited<ReturnType<typeof createTestUser>>;

  beforeAll(async () => {
    userA = await createTestUser("acc-a");
    userB = await createTestUser("acc-b");
  });

  afterAll(async () => {
    await cleanupUser(userA.user.id);
    await cleanupUser(userB.user.id);
  });

  it("user B cannot list user A accounts via owner-scoped list", async () => {
    const aList = await listAccounts(userA.user.id);
    const bList = await listAccounts(userB.user.id);
    expect(aList.some((a) => a.id === userA.account.id)).toBe(true);
    expect(bList.some((a) => a.id === userA.account.id)).toBe(false);
  });

  it("user B cannot GET user A account by id", async () => {
    await expect(
      getAccountForUser(userB.user.id, userA.account.id),
    ).rejects.toBeInstanceOf(ServiceError);
  });
});

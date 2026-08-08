import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import { createTransaction } from "@/src/server/services/transaction-service";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe("xss input", () => {
  it("rejects script payloads in title", async () => {
    const a = await createTestUser("xss");
    userIds.push(a.user.id);
    await expect(
      createTransaction(a.user.id, {
        type: "expense",
        title: '<script>alert(1)</script>',
        amountMinor: "100",
        accountId: a.account.id,
        categoryId: a.expenseCat.id,
        effectiveAt: new Date().toISOString(),
      }),
    ).rejects.toBeTruthy();
  });
});

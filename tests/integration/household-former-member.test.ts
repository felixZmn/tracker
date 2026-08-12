import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold, getHouseholdForMember } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { listTransactions } from "@/src/server/services/transaction-service";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe("former household member", () => {
  it("cannot read household after leave but keeps personal txs", async () => {
    const a = await createTestUser("fa");
    const b = await createTestUser("fb");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "X", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const personal = await createTransaction(b.user.id, {
      type: "expense",
      title: "Coffee",
      amountMinor: "350",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date().toISOString(),
    });

    await removeHouseholdMember(b.user.id, hh.id, b.user.id);
    await expect(getHouseholdForMember(b.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    const txs = await listTransactions(b.user.id);
    expect(txs.some((t) => t.id === personal.id)).toBe(true);

    await expect(
      createTransaction(a.user.id, {
        type: "expense",
        title: "Proxy after leave",
        amountMinor: "100",
        accountId: b.account.id,
        categoryId: b.expenseCat.id,
        effectiveAt: new Date().toISOString(),
        householdId: hh.id,
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTransaction,
  deleteTransaction,
  getTransactionForActor,
  updateTransaction,
} from "@/src/server/services/transaction-service";
import { ServiceError } from "@/src/server/api/service-error";
import { cleanupUser, createTestUser } from "./helpers";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("transactions service (money + authz)", () => {
  let userA: Awaited<ReturnType<typeof createTestUser>>;
  let userB: Awaited<ReturnType<typeof createTestUser>>;

  beforeAll(async () => {
    userA = await createTestUser("tx-a");
    userB = await createTestUser("tx-b");
  });

  afterAll(async () => {
    await cleanupUser(userA.user.id);
    await cleanupUser(userB.user.id);
  });

  it("creates income and expense with exact minor amounts", async () => {
    const income = await createTransaction(userA.user.id, {
      type: "income",
      title: "Paycheck",
      amountMinor: "250000",
      accountId: userA.account.id,
      categoryId: userA.incomeCat.id,
      effectiveAt: "2026-08-05T12:00:00.000Z",
    });
    expect(income.amountMinor).toBe(250000n);
    expect(income.type).toBe("income");

    const expense = await createTransaction(userA.user.id, {
      type: "expense",
      title: "Lunch",
      amountMinor: "1250",
      accountId: userA.account.id,
      categoryId: userA.expenseCat.id,
      effectiveAt: "2026-08-06T12:00:00.000Z",
    });
    expect(expense.amountMinor).toBe(1250n);
  });

  it("denies GET by id for another user", async () => {
    const tx = await createTransaction(userA.user.id, {
      type: "expense",
      title: "Private",
      amountMinor: "100",
      accountId: userA.account.id,
      categoryId: userA.expenseCat.id,
      effectiveAt: "2026-08-07T12:00:00.000Z",
    });

    await expect(getTransactionForActor(userB.user.id, tx.id)).rejects.toBeInstanceOf(
      ServiceError,
    );
  });

  it("updates and deletes own transaction", async () => {
    const tx = await createTransaction(userA.user.id, {
      type: "expense",
      title: "Editable",
      amountMinor: "500",
      accountId: userA.account.id,
      categoryId: userA.expenseCat.id,
      effectiveAt: "2026-08-08T12:00:00.000Z",
    });

    const updated = await updateTransaction(userA.user.id, tx.id, {
      title: "Edited",
      amountMinor: "750",
    });
    expect(updated.title).toBe("Edited");
    expect(updated.amountMinor).toBe(750n);

    await deleteTransaction(userA.user.id, tx.id);
    await expect(getTransactionForActor(userA.user.id, tx.id)).rejects.toBeInstanceOf(
      ServiceError,
    );
  });

  it("rejects float-like non-integer amount strings with decimals in MoneyMinor", async () => {
    await expect(
      createTransaction(userA.user.id, {
        type: "expense",
        title: "Bad",
        amountMinor: "12.34",
        accountId: userA.account.id,
        categoryId: userA.expenseCat.id,
        effectiveAt: "2026-08-08T12:00:00.000Z",
      }),
    ).rejects.toBeInstanceOf(ServiceError);
  });
});

import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/src/server/db/prisma", () => ({
  prisma: {
    householdMembership: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

import { prisma } from "@/src/server/db/prisma";
import {
  canSharedListMutateTransaction,
  assertActiveCoMembers,
} from "@/src/server/services/household-proxy-authz";
import { ServiceError } from "@/src/server/api/service-error";

const findFirst = prisma.householdMembership.findFirst as ReturnType<typeof vi.fn>;
const findMany = prisma.householdMembership.findMany as ReturnType<typeof vi.fn>;

describe("household-proxy-authz", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows owner of untagged personal row without membership check", async () => {
    const ok = await canSharedListMutateTransaction("u1", {
      userId: "u1",
      householdId: null,
      createdViaProxy: false,
      type: "expense",
    });
    expect(ok).toBe(true);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("allows owner of household-tagged row only when still active member", async () => {
    findFirst.mockResolvedValueOnce({ id: "m" });
    const ok = await canSharedListMutateTransaction("u1", {
      userId: "u1",
      householdId: "hh1",
      createdViaProxy: false,
      type: "expense",
    });
    expect(ok).toBe(true);
  });

  it("denies former owner of household-tagged row", async () => {
    findFirst.mockResolvedValueOnce(null);
    const ok = await canSharedListMutateTransaction("u1", {
      userId: "u1",
      householdId: "hh1",
      createdViaProxy: false,
      type: "expense",
    });
    expect(ok).toBe(false);
  });

  it("allows co-member on household-tagged expense", async () => {
    findFirst
      .mockResolvedValueOnce({ id: "a" })
      .mockResolvedValueOnce({ id: "b" });
    const ok = await canSharedListMutateTransaction("actor", {
      userId: "owner",
      householdId: "hh1",
      createdViaProxy: false,
      type: "expense",
    });
    expect(ok).toBe(true);
  });

  it("denies co-member on household-tagged income", async () => {
    const ok = await canSharedListMutateTransaction("actor", {
      userId: "owner",
      householdId: "hh1",
      createdViaProxy: false,
      type: "income",
    });
    expect(ok).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("denies self-entered personal untagged for co-member", async () => {
    findMany.mockResolvedValue([{ householdId: "hh1" }]);
    findFirst.mockResolvedValue({ id: "overlap" });
    const ok = await canSharedListMutateTransaction("actor", {
      userId: "owner",
      householdId: null,
      createdViaProxy: false,
      type: "expense",
    });
    expect(ok).toBe(false);
  });

  it("allows proxy-created after untag when still co-members", async () => {
    findMany.mockResolvedValue([{ householdId: "hh1" }]);
    findFirst.mockResolvedValue({ id: "overlap" });
    const ok = await canSharedListMutateTransaction("actor", {
      userId: "owner",
      householdId: null,
      createdViaProxy: true,
      type: "expense",
    });
    expect(ok).toBe(true);
  });

  it("denies non-co-member even if createdViaProxy", async () => {
    findMany.mockResolvedValue([{ householdId: "hh1" }]);
    findFirst.mockResolvedValue(null);
    const ok = await canSharedListMutateTransaction("stranger", {
      userId: "owner",
      householdId: null,
      createdViaProxy: true,
      type: "expense",
    });
    expect(ok).toBe(false);
  });

  it("denies tagged proxy mutate when only a different household overlaps", async () => {
    findFirst
      .mockResolvedValueOnce(null) // actor not in tx.householdId
      .mockResolvedValueOnce({ id: "owner-in-hh" });
    const ok = await canSharedListMutateTransaction("actor", {
      userId: "owner",
      householdId: "hh-tagged",
      createdViaProxy: true,
      type: "expense",
    });
    expect(ok).toBe(false);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("assertActiveCoMembers throws when not both active", async () => {
    findFirst.mockResolvedValueOnce({ id: "a" }).mockResolvedValueOnce(null);
    await expect(
      assertActiveCoMembers("actor", "owner", "hh1"),
    ).rejects.toBeInstanceOf(ServiceError);
  });
});

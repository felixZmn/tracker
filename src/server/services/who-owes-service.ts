import { prisma } from "@/src/server/db/prisma";
import { YearMonthSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";
import {
  getEffectiveShares,
  getHouseholdForMember,
  householdMemberLabel,
} from "@/src/server/services/household-service";
import {
  computeSettlementObligations,
  type SettlementTxInput,
} from "@/src/server/domain/settlement";
import { assertReferencedUsersAreHouseholdMembers } from "@/src/server/services/split-override";

export type WhoOwesWhomStatus = "live" | "active" | "stale";

export type WhoOwesWhomObligation = {
  fromUserId: string;
  toUserId: string;
  amountMinor: bigint;
};

export type WhoOwesWhom = {
  yearMonth: string;
  currency: string;
  status: WhoOwesWhomStatus;
  obligations: WhoOwesWhomObligation[];
  memberLabels: Record<string, string>;
};

function parseOverride(raw: unknown): { userId: string; shareBps: number }[] | null {
  if (!raw || !Array.isArray(raw)) return null;
  return raw.map((s) => {
    const row = s as { userId: string; shareBps: number };
    return { userId: row.userId, shareBps: row.shareBps };
  });
}

export async function getWhoOwesWhom(
  userId: string,
  householdId: string,
  yearMonthRaw: string,
): Promise<WhoOwesWhom> {
  const yearMonth = YearMonthSchema.safeParse(yearMonthRaw);
  if (!yearMonth.success) {
    throw new ServiceError("validation_error", "yearMonth must be YYYY-MM");
  }

  const household = await getHouseholdForMember(userId, householdId);
  const { start, end } = utcMonthRange(yearMonth.data);

  const householdTxs = await prisma.transaction.findMany({
    where: {
      householdId,
      voidedAt: null,
      type: { in: ["income", "expense"] },
      effectiveAt: { gte: start, lt: end },
    },
  });

  const settlementInputs: SettlementTxInput[] = [];
  for (const tx of householdTxs) {
    const override = parseOverride(tx.splitOverride);
    const shares =
      override ?? (await getEffectiveShares(householdId, tx.effectiveAt));
    settlementInputs.push({
      type: tx.type as "income" | "expense",
      payerUserId: tx.userId,
      amountMinor: tx.amountMinor,
      shares,
    });
  }

  const obligations = computeSettlementObligations(settlementInputs);

  const referencedIds = new Set<string>();
  for (const o of obligations) {
    referencedIds.add(o.fromUserId);
    referencedIds.add(o.toUserId);
  }
  for (const input of settlementInputs) {
    referencedIds.add(input.payerUserId);
    for (const share of input.shares) {
      referencedIds.add(share.userId);
    }
  }
  await assertReferencedUsersAreHouseholdMembers(householdId, referencedIds);

  const settlement = await prisma.settlement.findFirst({
    where: {
      householdId,
      yearMonth: yearMonth.data,
      status: { in: ["active", "stale"] },
    },
    orderBy: { createdAt: "desc" },
  });

  let status: WhoOwesWhomStatus = "live";
  if (settlement?.status === "active") {
    status = "active";
  } else if (settlement?.status === "stale") {
    status = "stale";
  }

  const members = await prisma.householdMembership.findMany({
    where: { householdId },
    select: { userId: true },
  });
  const allowed = new Set(members.map((m) => m.userId));
  const memberIds = [
    ...new Set(obligations.flatMap((o) => [o.fromUserId, o.toUserId])),
  ].filter((id) => allowed.has(id));
  const users = memberIds.length
    ? await prisma.user.findMany({
        where: { id: { in: memberIds } },
        select: { id: true, displayName: true, email: true },
      })
    : [];
  const memberLabels: Record<string, string> = {};
  for (const user of users) {
    memberLabels[user.id] = householdMemberLabel(user);
  }

  return {
    yearMonth: yearMonth.data,
    currency: household.currency,
    status,
    obligations: obligations.map((o) => ({
      fromUserId: o.fromUserId,
      toUserId: o.toUserId,
      amountMinor: o.amountMinor,
    })),
    memberLabels,
  };
}

export function serializeWhoOwesWhom(data: WhoOwesWhom) {
  return {
    yearMonth: data.yearMonth,
    currency: data.currency,
    status: data.status,
    obligations: data.obligations.map((o) => ({
      fromUserId: o.fromUserId,
      toUserId: o.toUserId,
      amountMinor: moneyToString(o.amountMinor),
    })),
    memberLabels: data.memberLabels,
  };
}

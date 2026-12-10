import { Prisma } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";
import {
  getEffectiveShares,
  getHouseholdForMember,
  householdMemberLabel,
} from "@/src/server/services/household-service";
import {
  computeSettlementObligations,
  type SettlementTxInput,
} from "@/src/server/domain/settlement";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";
import { YearMonthSchema } from "@/src/lib/schemas";
import type { ShareInput } from "@/src/server/domain/split";
import { assertReferencedUsersAreHouseholdMembers } from "@/src/server/services/split-override";

type TxClient = Prisma.TransactionClient;

async function resolveSettlementAccount(tx: TxClient, userId: string) {
  const preferred = await tx.account.findFirst({
    where: { userId, archivedAt: null, isDefault: true },
    orderBy: { createdAt: "asc" },
  });
  if (preferred) return preferred;
  const oldest = await tx.account.findFirst({
    where: { userId, archivedAt: null },
    orderBy: { createdAt: "asc" },
  });
  if (!oldest) {
    throw new ServiceError(
      "validation_error",
      "A household member has no usable account for settlement",
    );
  }
  return oldest;
}

async function labelsForUserIds(userIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return {};
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, displayName: true, email: true },
  });
  const labels: Record<string, string> = {};
  for (const user of users) {
    labels[user.id] = householdMemberLabel(user);
  }
  return labels;
}

function parseOverride(raw: unknown): ShareInput[] | null {
  if (!raw || !Array.isArray(raw)) return null;
  return raw.map((s) => {
    const row = s as { userId: string; shareBps: number };
    return { userId: row.userId, shareBps: row.shareBps };
  });
}

/**
 * Post settlements for a household calendar month.
 *
 * Permission model is flat by design: any active household member may settle
 * a month. There is no owner/admin role gate. Re-settle after stale is allowed;
 * concurrent settle is serialized via advisory lock + partial unique index.
 */
export async function settleHouseholdMonth(
  actorUserId: string,
  householdId: string,
  yearMonthRaw: string,
) {
  const yearMonth = YearMonthSchema.parse(yearMonthRaw);
  const household = await getHouseholdForMember(actorUserId, householdId);
  const { start, end } = utcMonthRange(yearMonth);
  const lockKey = `settle:${householdId}:${yearMonth}`;

  let result: {
    id: string;
    householdId: string;
    yearMonth: string;
    status: string;
    transfers: {
      id: string;
      fromUserId: string;
      toUserId: string;
      amountMinor: string;
      currency: string;
    }[];
  };

  try {
    result = await prisma.$transaction(
      async (txClient) => {
        await txClient.$executeRaw`
          SELECT pg_advisory_xact_lock(abs(hashtext(${lockKey})))
        `;

        const householdTxs = await txClient.transaction.findMany({
          where: {
            householdId,
            voidedAt: null,
            type: { in: ["income", "expense"] },
            effectiveAt: { gte: start, lt: end },
          },
        });

        if (householdTxs.length === 0) {
          throw new ServiceError("validation_error", "Nothing to settle for this month");
        }

        const settlementInputs: SettlementTxInput[] = [];
        for (const tx of householdTxs) {
          const override = parseOverride(tx.splitOverride);
          const shares =
            override ?? (await getEffectiveShares(householdId, tx.effectiveAt, txClient));
          settlementInputs.push({
            type: tx.type as "income" | "expense",
            payerUserId: tx.userId,
            amountMinor: tx.amountMinor,
            shares,
          });
        }

        const obligations = computeSettlementObligations(settlementInputs);
        const affectedUserIds = new Set<string>();
        for (const o of obligations) {
          affectedUserIds.add(o.fromUserId);
          affectedUserIds.add(o.toUserId);
        }
        for (const tx of householdTxs) {
          affectedUserIds.add(tx.userId);
        }
        for (const input of settlementInputs) {
          for (const share of input.shares) {
            affectedUserIds.add(share.userId);
          }
        }
        await assertReferencedUsersAreHouseholdMembers(householdId, affectedUserIds, txClient);

        for (const userId of affectedUserIds) {
          await resolveSettlementAccount(txClient, userId);
        }

        const prior = await txClient.settlement.findMany({
          where: {
            householdId,
            yearMonth,
            status: { in: ["active", "stale"] },
          },
          include: { transfers: true },
        });

        for (const prev of prior) {
          await txClient.transaction.updateMany({
            where: { settlementId: prev.id, voidedAt: null },
            data: { voidedAt: new Date(), updatedByUserId: actorUserId },
          });
          await txClient.settlement.update({
            where: { id: prev.id },
            data: { status: "voided" },
          });
        }

        const settlement = await txClient.settlement.create({
          data: {
            householdId,
            yearMonth,
            status: "active",
            createdByUserId: actorUserId,
          },
        });

        const transferRows = [];
        for (const o of obligations) {
          const transfer = await txClient.settlementTransfer.create({
            data: {
              settlementId: settlement.id,
              fromUserId: o.fromUserId,
              toUserId: o.toUserId,
              amountMinor: o.amountMinor,
              currency: household.currency,
            },
          });
          transferRows.push(transfer);

          const fromAccount = await resolveSettlementAccount(txClient, o.fromUserId);
          const toAccount = await resolveSettlementAccount(txClient, o.toUserId);

          const fromCat = await ensureSettlementCategory(txClient, o.fromUserId, "expense");
          const toCat = await ensureSettlementCategory(txClient, o.toUserId, "income");

          const title = `Household settlement ${yearMonth}`;
          const effectiveAt = new Date(
            Date.UTC(Number(yearMonth.slice(0, 4)), Number(yearMonth.slice(5, 7)) - 1, 28, 12, 0, 0),
          );

          await txClient.transaction.create({
            data: {
              userId: o.fromUserId,
              createdByUserId: actorUserId,
              updatedByUserId: actorUserId,
              createdViaProxy: actorUserId !== o.fromUserId,
              accountId: fromAccount.id,
              categoryId: fromCat.id,
              type: "settlement",
              title,
              description: "Settlement payment",
              amountMinor: o.amountMinor,
              currency: household.currency,
              effectiveAt,
              householdId,
              settlementId: settlement.id,
              settlementTransferId: transfer.id,
            },
          });

          await txClient.transaction.create({
            data: {
              userId: o.toUserId,
              createdByUserId: actorUserId,
              updatedByUserId: actorUserId,
              createdViaProxy: actorUserId !== o.toUserId,
              accountId: toAccount.id,
              categoryId: toCat.id,
              type: "settlement",
              title,
              description: "Settlement receipt",
              amountMinor: o.amountMinor,
              currency: household.currency,
              effectiveAt,
              householdId,
              settlementId: settlement.id,
              settlementTransferId: transfer.id,
            },
          });
        }

        if (prior[0]) {
          await txClient.settlement.update({
            where: { id: prior[0].id },
            data: { supersededBySettlementId: settlement.id },
          });
        }

        return {
          id: settlement.id,
          householdId,
          yearMonth,
          status: settlement.status,
          transfers: transferRows.map((t) => ({
            id: t.id,
            fromUserId: t.fromUserId,
            toUserId: t.toUserId,
            amountMinor: moneyToString(t.amountMinor),
            currency: t.currency,
          })),
        };
      },
      { isolationLevel: "Serializable", maxWait: 10_000, timeout: 30_000 },
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      (err.code === "P2002" || err.code === "P2034")
    ) {
      throw new ServiceError("conflict", "Settlement already in progress");
    }
    throw err;
  }

  return {
    ...result,
    memberLabels: await labelsForUserIds(
      result.transfers.flatMap((t) => [t.fromUserId, t.toUserId]),
    ),
  };
}

async function ensureSettlementCategory(
  tx: TxClient,
  userId: string,
  kind: "income" | "expense",
) {
  const name = kind === "income" ? "Settlement inflow" : "Settlement outflow";
  const existing = await tx.category.findFirst({
    where: { userId, name, kind },
  });
  if (existing) return existing;
  return tx.category.create({
    data: { userId, name, kind },
  });
}

export async function getSettlement(userId: string, householdId: string, yearMonthRaw: string) {
  await getHouseholdForMember(userId, householdId);
  const yearMonth = YearMonthSchema.parse(yearMonthRaw);
  const settlement = await prisma.settlement.findFirst({
    where: {
      householdId,
      yearMonth,
      status: { in: ["active", "stale"] },
    },
    include: { transfers: true },
    orderBy: { createdAt: "desc" },
  });
  if (!settlement) {
    throw new ServiceError("not_found", "Settlement not found");
  }
  const memberLabels = await labelsForUserIds(
    settlement.transfers.flatMap((t) => [t.fromUserId, t.toUserId]),
  );

  return {
    id: settlement.id,
    householdId: settlement.householdId,
    yearMonth: settlement.yearMonth,
    status: settlement.status,
    transfers: settlement.transfers.map((t) => ({
      id: t.id,
      fromUserId: t.fromUserId,
      toUserId: t.toUserId,
      amountMinor: moneyToString(t.amountMinor),
      currency: t.currency,
    })),
    memberLabels,
  };
}

export async function markSettlementsStaleForHouseholdMonth(
  tx: TxClient,
  householdId: string,
  effectiveAt: Date,
) {
  const y = effectiveAt.getUTCFullYear();
  const m = String(effectiveAt.getUTCMonth() + 1).padStart(2, "0");
  const yearMonth = `${y}-${m}`;
  await tx.settlement.updateMany({
    where: { householdId, yearMonth, status: "active" },
    data: { status: "stale" },
  });
}

import type { RecurringDefinition } from "@prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";
import { sanitizeOptionalText, sanitizeText } from "@/src/server/api/sanitize";
import {
  getHouseholdForMember,
  type ShareBpsInput,
} from "@/src/server/services/household-service";
import { MoneyMinorSchema, DayOfMonthSchema } from "@/src/lib/schemas";
import { assertPositiveMinor } from "@/src/server/domain/money";
import {
  isMonthDueForCatchUp,
  occurrenceDateUtc,
  shouldSkipMonthOnActivate,
} from "@/src/server/domain/recurring-schedule";
import { markSettlementsStaleForHouseholdMonth } from "@/src/server/services/settlement-service";
import { moneyToString } from "@/src/server/api/serialize";

export type CreateRecurringInput = {
  kind: "income" | "expense";
  title: string;
  description?: string | null;
  amountMinor: string | number | bigint;
  accountId: string;
  categoryId: string;
  householdId?: string | null;
  dayOfMonth: number;
  active?: boolean;
  splitOverride?: ShareBpsInput[] | null;
};

export type PatchRecurringInput = {
  title?: string;
  description?: string | null;
  amountMinor?: string | number | bigint;
  accountId?: string;
  categoryId?: string;
  dayOfMonth?: number;
  active?: boolean;
};

function parsePositiveAmount(raw: string | number | bigint): bigint {
  const parsed = MoneyMinorSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ServiceError("validation_error", "amountMinor must be an integer string");
  }
  try {
    assertPositiveMinor(parsed.data);
  } catch {
    throw new ServiceError("validation_error", "amountMinor must be > 0");
  }
  return parsed.data;
}

function utcYearMonth(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function addUtcMonths(yearMonth: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) throw new Error("invalid yearMonth");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return utcYearMonth(d);
}

async function assertRecurringAuthz(
  userId: string,
  definition: Pick<RecurringDefinition, "userId" | "householdId">,
) {
  if (!definition.householdId) {
    if (definition.userId !== userId) {
      throw new ServiceError("forbidden", "Not allowed to access this recurring definition");
    }
    return;
  }
  await getHouseholdForMember(userId, definition.householdId);
}

async function getRecurringForAuthz(userId: string, definitionId: string) {
  const definition = await prisma.recurringDefinition.findFirst({
    where: { id: definitionId, deletedAt: null },
  });
  if (!definition) {
    throw new ServiceError("not_found", "Recurring definition not found");
  }
  await assertRecurringAuthz(userId, definition);
  return definition;
}

export async function listRecurringDefinitions(userId: string) {
  const memberships = await prisma.householdMembership.findMany({
    where: { userId, status: "active" },
    select: { householdId: true },
  });
  const householdIds = memberships.map((m) => m.householdId);

  return prisma.recurringDefinition.findMany({
    where: {
      deletedAt: null,
      OR: [{ userId, householdId: null }, { householdId: { in: householdIds } }],
    },
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
  });
}

export async function createRecurringDefinition(
  userId: string,
  input: CreateRecurringInput,
) {
  const title = sanitizeText(input.title, { maxLength: 200 });
  const description = sanitizeOptionalText(input.description ?? undefined, {
    maxLength: 2000,
  });
  const amountMinor = parsePositiveAmount(input.amountMinor);
  const dayOfMonth = DayOfMonthSchema.parse(input.dayOfMonth);
  const active = input.active !== false;

  return prisma.$transaction(async (db) => {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.currency) {
      throw new ServiceError("validation_error", "Set your currency before creating recurring");
    }

    const account = await db.account.findFirst({
      where: { id: input.accountId, userId, archivedAt: null },
    });
    if (!account) {
      throw new ServiceError("not_found", "Account not found");
    }
    if (account.currency !== user.currency) {
      throw new ServiceError("validation_error", "Account currency mismatch");
    }

    const category = await db.category.findFirst({
      where: { id: input.categoryId, userId, archivedAt: null },
    });
    if (!category) {
      throw new ServiceError("not_found", "Category not found");
    }
    if (category.kind !== input.kind) {
      throw new ServiceError("validation_error", "Category kind must match recurring kind");
    }

    let householdId: string | null = null;
    if (input.householdId) {
      const membership = await db.householdMembership.findFirst({
        where: { householdId: input.householdId, userId, status: "active" },
        include: { household: true },
      });
      if (!membership) {
        throw new ServiceError("forbidden", "Not a household member");
      }
      if (membership.household.currency !== user.currency) {
        throw new ServiceError("validation_error", "Household currency must match your currency");
      }
      householdId = input.householdId;
    }

    return db.recurringDefinition.create({
      data: {
        userId,
        kind: input.kind,
        title,
        description: description ?? null,
        amountMinor,
        currency: user.currency,
        accountId: account.id,
        categoryId: category.id,
        householdId,
        dayOfMonth,
        active,
        splitOverride: input.splitOverride ?? undefined,
      },
    });
  });
}

export async function patchRecurringDefinition(
  userId: string,
  definitionId: string,
  input: PatchRecurringInput,
) {
  const existing = await getRecurringForAuthz(userId, definitionId);

  const data: {
    title?: string;
    description?: string | null;
    amountMinor?: bigint;
    accountId?: string;
    categoryId?: string;
    dayOfMonth?: number;
    active?: boolean;
  } = {};

  if (input.title !== undefined) {
    data.title = sanitizeText(input.title, { maxLength: 200 });
  }
  if (input.description !== undefined) {
    data.description =
      input.description === null
        ? null
        : (sanitizeOptionalText(input.description, { maxLength: 2000 }) ?? null);
  }
  if (input.amountMinor !== undefined) {
    data.amountMinor = parsePositiveAmount(input.amountMinor);
  }
  if (input.dayOfMonth !== undefined) {
    data.dayOfMonth = DayOfMonthSchema.parse(input.dayOfMonth);
  }
  if (input.active !== undefined) {
    data.active = input.active;
  }

  return prisma.$transaction(async (db) => {
    if (input.accountId !== undefined) {
      const account = await db.account.findFirst({
        where: { id: input.accountId, userId: existing.userId, archivedAt: null },
      });
      if (!account) {
        throw new ServiceError("not_found", "Account not found");
      }
      data.accountId = account.id;
    }
    if (input.categoryId !== undefined) {
      const category = await db.category.findFirst({
        where: { id: input.categoryId, userId: existing.userId, archivedAt: null },
      });
      if (!category) {
        throw new ServiceError("not_found", "Category not found");
      }
      if (category.kind !== existing.kind) {
        throw new ServiceError("validation_error", "Category kind must match recurring kind");
      }
      data.categoryId = category.id;
    }

    return db.recurringDefinition.update({
      where: { id: definitionId },
      data,
    });
  });
}

export async function deleteRecurringDefinition(userId: string, definitionId: string) {
  await getRecurringForAuthz(userId, definitionId);
  await prisma.recurringDefinition.update({
    where: { id: definitionId },
    data: { deletedAt: new Date(), active: false },
  });
}

export function serializeRecurringDefinition(definition: RecurringDefinition) {
  return {
    id: definition.id,
    kind: definition.kind,
    title: definition.title,
    description: definition.description,
    amountMinor: moneyToString(definition.amountMinor),
    currency: definition.currency,
    accountId: definition.accountId,
    categoryId: definition.categoryId,
    householdId: definition.householdId,
    dayOfMonth: definition.dayOfMonth,
    active: definition.active,
  };
}

function wasActiveOnOccurrence(
  definition: RecurringDefinition,
  occurrence: Date,
): boolean {
  if (definition.createdAt > occurrence) {
    return false;
  }
  if (definition.deletedAt && definition.deletedAt <= occurrence) {
    return false;
  }
  return definition.active;
}

export async function runDueRecurring(
  userId: string,
  now = new Date(),
): Promise<{ createdCount: number }> {
  const memberships = await prisma.householdMembership.findMany({
    where: { userId, status: "active" },
    select: { householdId: true },
  });
  const householdIds = memberships.map((m) => m.householdId);

  const definitions = await prisma.recurringDefinition.findMany({
    where: {
      active: true,
      deletedAt: null,
      OR: [{ userId, householdId: null }, { householdId: { in: householdIds } }],
    },
  });

  const currentMonth = utcYearMonth(now);
  const previousMonth = addUtcMonths(currentMonth, -1);
  const monthsToCheck = [previousMonth, currentMonth];

  let createdCount = 0;

  for (const definition of definitions) {
    for (const yearMonth of monthsToCheck) {
      const occurrence = occurrenceDateUtc(yearMonth, definition.dayOfMonth);
      if (!wasActiveOnOccurrence(definition, occurrence)) {
        continue;
      }

      const createdYm = utcYearMonth(definition.createdAt);
      if (
        yearMonth === createdYm &&
        shouldSkipMonthOnActivate(yearMonth, definition.dayOfMonth, now)
      ) {
        continue;
      }

      if (!isMonthDueForCatchUp(yearMonth, definition.dayOfMonth, now)) {
        continue;
      }

      const existingOccurrence = await prisma.recurringOccurrence.findUnique({
        where: {
          definitionId_yearMonth: { definitionId: definition.id, yearMonth },
        },
      });
      if (existingOccurrence) {
        continue;
      }

      const created = await prisma.$transaction(async (db) => {
        const dup = await db.recurringOccurrence.findUnique({
          where: {
            definitionId_yearMonth: { definitionId: definition.id, yearMonth },
          },
        });
        if (dup) return null;

        const tx = await db.transaction.create({
          data: {
            userId: definition.userId,
            accountId: definition.accountId,
            categoryId: definition.categoryId,
            type: definition.kind,
            title: definition.title,
            description: definition.description,
            amountMinor: definition.amountMinor,
            currency: definition.currency,
            effectiveAt: occurrence,
            householdId: definition.householdId,
            splitOverride: definition.splitOverride ?? undefined,
          },
        });

        await db.recurringOccurrence.create({
          data: {
            definitionId: definition.id,
            yearMonth,
            transactionId: tx.id,
          },
        });

        if (definition.householdId) {
          await markSettlementsStaleForHouseholdMonth(
            db,
            definition.householdId,
            occurrence,
          );
        }

        return tx;
      });

      if (created) {
        createdCount += 1;
      }
    }
  }

  return { createdCount };
}

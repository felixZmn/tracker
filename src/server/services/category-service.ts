import type { Category, CategoryKind } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeOptionalText, sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { STARTER_CATEGORIES } from "@/src/server/domain/default-categories";

export async function listCategories(userId: string): Promise<Category[]> {
  await ensureStarterCategories(userId);
  return prisma.category.findMany({
    where: { userId, archivedAt: null },
    orderBy: [{ kind: "asc" }, { name: "asc" }],
  });
}

export async function getCategoryForUser(
  userId: string,
  categoryId: string,
): Promise<Category> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });
  if (!category) {
    throw new ServiceError("not_found", "Category not found");
  }
  return category;
}

export type CreateCategoryInput = {
  name: string;
  kind: CategoryKind;
  helpText?: string | null;
};

export async function createCategory(
  userId: string,
  input: CreateCategoryInput,
): Promise<Category> {
  if (input.kind !== "income" && input.kind !== "expense") {
    throw new ServiceError("validation_error", "kind must be income or expense");
  }
  const name = sanitizeText(input.name, { maxLength: 120 });
  const helpText =
    sanitizeOptionalText(input.helpText ?? undefined, { maxLength: 500 }) ?? null;

  const conflict = await prisma.category.findFirst({
    where: { userId, name, kind: input.kind, archivedAt: null },
  });
  if (conflict) {
    throw new ServiceError("conflict", "An active category with this name and kind already exists");
  }

  return prisma.category.create({
    data: {
      userId,
      name,
      kind: input.kind,
      helpText,
    },
  });
}

export type UpdateCategoryInput = {
  name?: string;
  helpText?: string | null;
  archived?: true;
};

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: UpdateCategoryInput,
): Promise<Category> {
  const existing = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });
  if (!existing) {
    throw new ServiceError("not_found", "Category not found");
  }

  const data: {
    name?: string;
    helpText?: string | null;
    archivedAt?: Date;
  } = {};

  if (input.name !== undefined) {
    data.name = sanitizeText(input.name, { maxLength: 120 });
  }
  if (input.helpText !== undefined) {
    data.helpText =
      input.helpText === null || input.helpText === ""
        ? null
        : (sanitizeOptionalText(input.helpText, { maxLength: 500 }) ?? null);
  }
  if (input.archived === true) {
    data.archivedAt = new Date();
  }

  if (Object.keys(data).length === 0) {
    throw new ServiceError("validation_error", "No updates provided");
  }

  const nextName = data.name ?? existing.name;
  const nextKind = existing.kind;
  const willBeActive = data.archivedAt === undefined && existing.archivedAt === null;
  if (willBeActive && (data.name !== undefined || input.archived === undefined)) {
    const conflict = await prisma.category.findFirst({
      where: {
        userId,
        name: nextName,
        kind: nextKind,
        archivedAt: null,
        NOT: { id: categoryId },
      },
    });
    if (conflict) {
      throw new ServiceError(
        "conflict",
        "An active category with this name and kind already exists",
      );
    }
  }

  return prisma.category.update({
    where: { id: categoryId },
    data,
  });
}

/**
 * Provision starter categories once per user (FR-001 / FR-005).
 * Counts ALL category rows (including archived). Concurrent-safe via user row lock.
 */
export async function ensureStarterCategories(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new ServiceError("not_found", "User not found");
    }
    if (user.defaultCategoriesProvisionedAt != null) {
      return;
    }

    const total = await tx.category.count({ where: { userId } });
    if (total === 0) {
      for (const starter of STARTER_CATEGORIES) {
        const existing = await tx.category.findFirst({
          where: {
            userId,
            name: starter.name,
            kind: starter.kind,
            archivedAt: null,
          },
        });
        if (existing) continue;
        await tx.category.create({
          data: {
            userId,
            name: starter.name,
            kind: starter.kind,
            helpText: starter.helpText,
          },
        });
      }
    }

    await tx.user.update({
      where: { id: userId },
      data: { defaultCategoriesProvisionedAt: new Date() },
    });
  });
}

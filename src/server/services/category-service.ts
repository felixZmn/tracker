import type { Category, CategoryKind } from "@prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";

export async function listCategories(userId: string): Promise<Category[]> {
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
};

export async function createCategory(
  userId: string,
  input: CreateCategoryInput,
): Promise<Category> {
  if (input.kind !== "income" && input.kind !== "expense") {
    throw new ServiceError("validation_error", "kind must be income or expense");
  }
  const name = sanitizeText(input.name, { maxLength: 120 });

  return prisma.category.create({
    data: {
      userId,
      name,
      kind: input.kind,
    },
  });
}

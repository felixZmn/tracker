import type { ApiCategory } from "@/src/lib/api-client";

export type RecurringCategoryKind = "income" | "expense" | "transfer";

/**
 * Choose which category id to keep when the available category list changes.
 * Keep the current id when it is still in the list. Only fall back to the first
 * matching category when the current id is empty — never replace a foreign id
 * with the editor's first category while the owner's list is still loading.
 */
export function resolveRecurringCategoryId(
  currentCategoryId: string,
  categories: Pick<ApiCategory, "id" | "kind">[],
  kind: RecurringCategoryKind,
): string {
  if (kind === "transfer") return currentCategoryId;
  const matching = categories.filter((c) => c.kind === kind);
  if (matching.some((c) => c.id === currentCategoryId)) {
    return currentCategoryId;
  }
  if (currentCategoryId === "") {
    return matching[0]?.id ?? "";
  }
  return currentCategoryId;
}

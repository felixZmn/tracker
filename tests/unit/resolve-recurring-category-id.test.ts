import { describe, expect, it } from "vitest";
import { resolveRecurringCategoryId } from "@/src/lib/resolve-recurring-category-id";

describe("resolveRecurringCategoryId", () => {
  const ownerEntertainment = { id: "cat-marlene-ent", kind: "expense" as const };
  const ownerFood = { id: "cat-marlene-food", kind: "expense" as const };
  const editorFirst = { id: "cat-felix-first", kind: "expense" as const };
  const editorSecond = { id: "cat-felix-second", kind: "expense" as const };
  const income = { id: "cat-income", kind: "income" as const };

  it("keeps a category that belongs to the designated owner", () => {
    expect(
      resolveRecurringCategoryId("cat-marlene-ent", [ownerEntertainment, ownerFood], "expense"),
    ).toBe("cat-marlene-ent");
  });

  it("does not replace a foreign category with the editor's first category", () => {
    expect(
      resolveRecurringCategoryId("cat-marlene-ent", [editorFirst, editorSecond], "expense"),
    ).toBe("cat-marlene-ent");
  });

  it("defaults to the first matching category only when the current id is empty", () => {
    expect(resolveRecurringCategoryId("", [editorFirst, editorSecond], "expense")).toBe(
      "cat-felix-first",
    );
  });

  it("ignores categories of the wrong kind when defaulting", () => {
    expect(resolveRecurringCategoryId("", [income, editorFirst], "expense")).toBe(
      "cat-felix-first",
    );
  });

  it("leaves the current id alone for transfers", () => {
    expect(resolveRecurringCategoryId("cat-marlene-ent", [editorFirst], "transfer")).toBe(
      "cat-marlene-ent",
    );
  });
});

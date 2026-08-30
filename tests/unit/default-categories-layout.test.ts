import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(relativePath: string): string {
  return readFileSync(resolve(relativePath), "utf8");
}

describe("default categories layout / contracts", () => {
  it("documents GET/POST/PATCH and soft-archive in the API contract", () => {
    const api = source("specs/014-default-categories/contracts/categories-api.md");
    expect(api).toContain("GET /api/v1/categories");
    expect(api).toContain("POST /api/v1/categories");
    expect(api).toContain("PATCH /api/v1/categories/{categoryId}");
    expect(api).toContain('"archived": true');
  });

  it("documents permanent help in the UI contract", () => {
    const ui = source("specs/014-default-categories/contracts/category-help-ui.md");
    expect(ui.toLowerCase()).toContain("permanently");
    expect(ui.toLowerCase()).not.toContain("on demand");
  });

  it("shows help text permanently and supports archive in CategorySettings", () => {
    const settings = source("src/components/CategorySettings.tsx");
    expect(settings).toMatch(/helpText|help text/i);
    expect(settings).toMatch(/archived:\s*true|Archive/);
    expect(settings).not.toMatch(/\bInfo\b/);
  });

  it("shows selected category help permanently in Add Transaction picker", () => {
    const dialog = source("src/components/AddTransactionDialog.tsx");
    expect(dialog).toMatch(/helpText/);
    expect(dialog).not.toMatch(/\bInfo\b/);
  });
});

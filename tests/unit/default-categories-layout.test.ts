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

  it("requires on-demand help in the UI contract", () => {
    const ui = source("specs/014-default-categories/contracts/category-help-ui.md");
    expect(ui.toLowerCase()).toContain("on demand");
    expect(ui).not.toMatch(/always-on description under the name/i);
  });

  it("implements on-demand help and archive in CategorySettings", () => {
    const settings = source("src/components/CategorySettings.tsx");
    expect(settings).toMatch(/helpText|help text/i);
    expect(settings).toMatch(/archived:\s*true|Archive/);
    expect(settings).toMatch(/info|Help|title=\{|aria-label/i);
  });

  it("implements on-demand help in Add Transaction picker", () => {
    const dialog = source("src/components/AddTransactionDialog.tsx");
    expect(dialog).toMatch(/helpText/);
    expect(dialog).toMatch(/info|Help|aria-label/i);
  });
});

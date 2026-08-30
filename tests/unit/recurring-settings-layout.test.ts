import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(relativePath: string): string {
  return readFileSync(resolve(relativePath), "utf8");
}

describe("recurring settings layout", () => {
  it("uses grid rows, no inline add form, and Add rule header button (SC-004, FR-006a)", () => {
    const settings = source("src/components/RecurringSettings.tsx");
    expect(settings).toContain("grid-cols-[1fr_auto]");
    expect(settings).toContain('data-testid="recurring-add-rule"');
    expect(settings).not.toMatch(/Add recurring rule[\s\S]*<form/);
    expect(settings).not.toContain("onSubmit={onCreate}");
  });

  it("RecurringRuleDialog exposes dialog accessibility attributes", () => {
    const dialog = source("src/components/RecurringRuleDialog.tsx");
    expect(dialog).toContain('aria-modal="true"');
    expect(dialog).toContain("aria-labelledby={titleId}");
    expect(dialog).toContain('role="dialog"');
  });

  it("help copy references background schedule, not dashboard (FR-008)", () => {
    const settings = source("src/components/RecurringSettings.tsx");
    expect(settings).toContain("background schedule");
    expect(settings.toLowerCase()).not.toContain("open the dashboard");
    expect(settings.toLowerCase()).not.toContain("when you open the dashboard");
  });
});

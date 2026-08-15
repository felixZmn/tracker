import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(relativePath: string): string {
  return readFileSync(resolve(relativePath), "utf8");
}

describe("settle view UI contract and layout", () => {
  it("lists existing paths and status map in the UI contract", () => {
    const contract = source("specs/011-settle-view-ux/contracts/settle-view-ui.md");
    expect(contract).toContain("who-owes-whom");
    expect(contract).toContain("settlements");
    expect(contract).toContain("?month=");
    expect(contract).toContain("live");
    expect(contract).toContain("Not settled yet");
    expect(contract).toContain("active");
    expect(contract).toContain("Settled");
    expect(contract).toContain("stale");
    expect(contract).toContain("Out of date");
  });

  it("uses MonthSwitcher and page month on settle, without Load", () => {
    const page = source("app/(app)/households/[householdId]/settle/page.tsx");
    expect(page).toContain("MonthSwitcher");
    expect(page).toContain("searchParams");
    expect(page).toContain("month");
    expect(page).toContain("viewerUserId");
    expect(page).not.toContain("Load");
    expect(page).toContain("default account");

    const panel = source("src/components/SettlementPanel.tsx");
    expect(panel).not.toContain("MonthSwitcher");
    expect(panel).not.toContain(">Load<");
    expect(panel).not.toContain("Settle / re-settle");
    expect(panel).not.toContain("window.confirm");
    expect(panel).toContain("Not settled yet");
    expect(panel).toContain("Settled");
    expect(panel).toContain("Out of date");
    expect(panel).toContain("live obligations");
    expect(panel).not.toContain("pairwise");
    expect(panel).not.toContain(">Stale<");
    expect(panel).not.toContain(">Active<");
    expect(panel).not.toContain(">Live<");

    const dashboard = source("app/(app)/households/[householdId]/dashboard/page.tsx");
    expect(dashboard).toContain("month=");
    expect(dashboard).toContain("Settle month");
  });
});

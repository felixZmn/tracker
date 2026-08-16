import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(relativePath: string): string {
  return readFileSync(resolve(relativePath), "utf8");
}

describe("household navigation layout", () => {
  it("keeps primary nav hrefs and names dashboard and settings paths in the contract", () => {
    const nav = source("src/components/primary-nav.ts");
    expect(nav).toContain('href: "/dashboard"');
    expect(nav).toContain('href: "/households"');

    const contract = source("specs/012-household-nav/contracts/household-nav-ui.md");
    expect(contract).toContain("/households");
    expect(contract).toContain("/households/{householdId}/dashboard");
    expect(contract).toContain("/households/{householdId}/settings");
  });

  it("resolves Households to a dashboard or empty state, not the old list landing", () => {
    const page = source("app/(app)/households/page.tsx");
    expect(page).toContain("resolvePrimaryHousehold");
    expect(page).toContain("redirect");
    expect(page).toContain("PendingInvites");
    expect(page).toContain("createOnly");
  });

  it("points dashboard Members/settings at /settings and not a hash on the list", () => {
    const dashboard = source("app/(app)/households/[householdId]/dashboard/page.tsx");
    expect(dashboard).toContain("/settings");
    expect(dashboard).not.toContain("#household-");
    expect(dashboard).toContain("touchLastUsedHousehold");
    expect(dashboard).toContain("HouseholdSwitcher");
    expect(dashboard).toContain("PendingInvites");
    expect(dashboard).not.toContain("HouseholdPanel");

    const nav = source("src/components/primary-nav.ts");
    expect(nav).toContain('href: "/households"');
  });

  it("hides the switcher for one household and lists names including current when there are more", () => {
    const switcher = source("src/components/HouseholdSwitcher.tsx");
    expect(switcher).toContain("if (households.length <= 1) return null");
    expect(switcher).toContain("currentId");
    expect(switcher).toContain("h.name");
    expect(switcher).toContain("option");
    expect(switcher).not.toContain("touchLastUsedHousehold");
    expect(switcher).not.toContain("/api/v1/me/last-used");
  });

  it("keeps settings as HouseholdPanel without incoming invites; create and leave navigate correctly", () => {
    const settings = source("app/(app)/households/[householdId]/settings/page.tsx");
    expect(settings).toContain("HouseholdPanel");
    expect(settings).not.toContain("PendingInvites");
    expect(settings).toContain("householdId");

    const panel = source("src/components/HouseholdPanel.tsx");
    expect(panel).toContain("/households/");
    expect(panel).toContain("/dashboard");
    const leaveGate = panel.indexOf('if (confirm.kind === "leave")');
    const householdsPush = panel.indexOf('router.push("/households")');
    expect(leaveGate).toBeGreaterThanOrEqual(0);
    expect(householdsPush).toBeGreaterThan(leaveGate);
    expect(panel).not.toContain('router.push("/dashboard")');
  });

  it("sends token accept to that household dashboard", () => {
    const tokenPage = source("app/(app)/invites/[token]/page.tsx");
    expect(tokenPage).toContain("/households/");
    expect(tokenPage).toContain("/dashboard");
    expect(tokenPage).not.toMatch(/router\.push\("\/households"\)/);
  });
});

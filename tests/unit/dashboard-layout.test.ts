import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(relativePath: string): string {
  return readFileSync(resolve(relativePath), "utf8");
}

function indexOfToken(haystack: string, token: string): number {
  const index = haystack.indexOf(token);
  expect(index, `missing ${token}`).toBeGreaterThanOrEqual(0);
  return index;
}

describe("dashboard layout composition", () => {
  it("keeps personal page order month → balances → Sankey → trend charts → transactions", () => {
    const page = source("app/(app)/dashboard/page.tsx");
    const month = indexOfToken(page, "MonthSwitcher");
    const extras = indexOfToken(page, "DashboardExtras");
    const sankey = indexOfToken(page, "CashflowSankey");
    const charts = indexOfToken(page, "DashboardTrendCharts");
    const transactions = indexOfToken(page, "          Transactions");
    expect(month).toBeLessThan(extras);
    expect(extras).toBeLessThan(sankey);
    expect(sankey).toBeLessThan(charts);
    expect(charts).toBeLessThan(transactions);
  });

  it("keeps income vs expenses out of DashboardExtras and before category bars", () => {
    const extras = source("src/components/DashboardExtras.tsx");
    expect(extras).not.toContain("IncomeExpenseBars");

    const charts = source("src/components/DashboardTrendCharts.tsx");
    expect(indexOfToken(charts, "IncomeExpenseBars")).toBeLessThan(
      indexOfToken(charts, "CategoryExpenseBars"),
    );
  });

  it("keeps household diagram order and omits personal extras", () => {
    const view = source("src/components/HouseholdDashboardView.tsx");
    expect(indexOfToken(view, "CashflowSankey")).toBeLessThan(
      indexOfToken(view, "IncomeExpenseBars"),
    );
    expect(indexOfToken(view, "IncomeExpenseBars")).toBeLessThan(
      indexOfToken(view, "CategoryExpenseBars"),
    );
    expect(indexOfToken(view, "CategoryExpenseBars")).toBeLessThan(
      indexOfToken(view, "SpendByMemberCard"),
    );
    expect(indexOfToken(view, "SpendByMemberCard")).toBeLessThan(
      indexOfToken(view, "WhoOwesWhomPanel"),
    );
    expect(indexOfToken(view, "WhoOwesWhomPanel")).toBeLessThan(
      indexOfToken(view, "<TransactionList"),
    );
    expect(view).not.toContain("AccountBalanceList");
    expect(view).toContain("Loading spending…");

    const card = source("src/components/SpendByMemberCard.tsx");
    expect(card).toContain("Spent by member");
    expect(card).toContain("Total");
    expect(card).toContain("formatMoneyDisplay");
    expect(card).not.toContain("MonthSwitcher");
  });

  it("clears household transactions before the next dashboard fetch", () => {
    const view = source("src/components/HouseholdDashboardView.tsx");
    const clear = view.indexOf("setTransactions(null)");
    const awaiting = view.indexOf("await Promise.all");
    expect(clear, "setTransactions(null)").toBeGreaterThanOrEqual(0);
    expect(clear).toBeLessThan(awaiting);
  });

  it("clears spend-by-member before the next dashboard fetch", () => {
    const view = source("src/components/HouseholdDashboardView.tsx");
    const clear = view.indexOf("setSpendByMember(null)");
    const awaiting = view.indexOf("await Promise.all");
    expect(clear, "setSpendByMember(null)").toBeGreaterThanOrEqual(0);
    expect(clear).toBeLessThan(awaiting);
  });

  it("refetches the household dashboard after a listed transaction changes", () => {
    const view = source("src/components/HouseholdDashboardView.tsx");
    expect(view).toContain("onMutated=");
    const dialog = source("src/components/EditTransactionDialog.tsx");
    const mutated = dialog.indexOf("onMutated?.()");
    const refresh = dialog.indexOf("router.refresh()");
    expect(mutated, "onMutated?.()").toBeGreaterThanOrEqual(0);
    expect(refresh).toBeGreaterThan(mutated);
    expect(refresh - mutated).toBeLessThan(80);
  });

  it("does not put a month control on the category chart", () => {
    const chart = source("src/components/CategoryExpenseBars.tsx");
    expect(chart).not.toContain("MonthSwitcher");
    expect(chart).not.toContain("month=");
    expect(chart).not.toContain("endMonth=");
  });

  it("uses plain-language who-owes-whom status badges", () => {
    const panel = source("src/components/WhoOwesWhomPanel.tsx");
    expect(panel).toContain('label: "Not settled yet"');
    expect(panel).toContain('label: "Settled"');
    expect(panel).toContain('label: "Out of date"');
    expect(panel).not.toContain('label: "Live"');
    expect(panel).not.toContain('label: "Active"');
    expect(panel).not.toContain('label: "Stale"');
  });
});

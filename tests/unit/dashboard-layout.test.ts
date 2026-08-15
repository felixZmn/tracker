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
      indexOfToken(view, "WhoOwesWhomPanel"),
    );
    expect(view).not.toContain("AccountBalanceList");
    expect(view).not.toContain("TransactionList");
  });

  it("does not put a month control on the category chart", () => {
    const chart = source("src/components/CategoryExpenseBars.tsx");
    expect(chart).not.toContain("MonthSwitcher");
    expect(chart).not.toContain("month=");
    expect(chart).not.toContain("endMonth=");
  });
});

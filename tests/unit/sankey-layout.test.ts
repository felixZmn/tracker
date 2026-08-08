import { describe, expect, it } from "vitest";
import {
  buildSankeyModel,
  labelsWithinChartBounds,
} from "@/src/lib/sankey-layout";

describe("buildSankeyModel", () => {
  it("maps incomes to the left and hub, expenses to the right", () => {
    const model = buildSankeyModel({
      incomes: [
        { label: "Salary", amountMinor: "500000" },
        { label: "Freelance", amountMinor: "100000" },
      ],
      expenses: [{ label: "Rent", amountMinor: "200000" }],
      leftoverMinor: "400000",
    });

    expect(model).not.toBeNull();
    const incomeNodes = model!.nodes.filter((n) => n.kind === "income");
    const expenseNodes = model!.nodes.filter((n) => n.kind === "expense");
    const hub = model!.nodes.find((n) => n.kind === "hub");

    expect(incomeNodes).toHaveLength(2);
    expect(expenseNodes).toHaveLength(1);
    expect(hub).toBeDefined();
    expect(incomeNodes.every((n) => n.side === "left")).toBe(true);
    expect(expenseNodes.every((n) => n.side === "right")).toBe(true);

    for (const income of incomeNodes) {
      expect(
        model!.links.some(
          (l) => l.sourceId === income.id && l.targetId === hub!.id,
        ),
      ).toBe(true);
    }
    for (const expense of expenseNodes) {
      expect(
        model!.links.some(
          (l) => l.sourceId === hub!.id && l.targetId === expense.id,
        ),
      ).toBe(true);
    }
  });

  it("adds shortfall on the right when leftover is negative", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Salary", amountMinor: "100000" }],
      expenses: [{ label: "Rent", amountMinor: "250000" }],
      leftoverMinor: "-150000",
    });

    expect(model).not.toBeNull();
    const shortfall = model!.nodes.find((n) => n.kind === "shortfall");
    expect(shortfall).toBeDefined();
    expect(shortfall!.side).toBe("right");
    expect(shortfall!.name).toBe("Shortfall");
    expect(
      model!.links.some(
        (l) => l.sourceId.includes("hub") && l.targetId === shortfall!.id,
      ),
    ).toBe(true);
    expect(model!.nodes.some((n) => n.kind === "leftover")).toBe(false);
  });

  it("keeps label bounding boxes inside chart padding", () => {
    const model = buildSankeyModel({
      incomes: [
        { label: "Primary employment income", amountMinor: "800000" },
        { label: "Side project", amountMinor: "50000" },
      ],
      expenses: [
        { label: "Housing and utilities", amountMinor: "300000" },
        { label: "Groceries", amountMinor: "120000" },
      ],
      leftoverMinor: "430000",
    });

    expect(model).not.toBeNull();
    expect(labelsWithinChartBounds(model!.nodes)).toBe(true);
  });

  it("returns null when there are no positive links", () => {
    expect(
      buildSankeyModel({
        incomes: [],
        expenses: [],
        leftoverMinor: "0",
      }),
    ).toBeNull();
  });
});

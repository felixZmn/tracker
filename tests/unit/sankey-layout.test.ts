import { describe, expect, it } from "vitest";
import {
  buildSankeyModel,
  CHART_WIDTH,
  estimateLabelWidth,
  innerSankeyWidth,
  LABEL_EDGE,
  LABEL_GAP,
  LABEL_PAD,
  labelsWithinChartBounds,
  sideLabelPads,
  svgWidthForPads,
} from "@/src/lib/sankey-layout";

/** Personal dashboard and HouseholdDashboardView both render CashflowSankey → buildSankeyModel. */
describe("buildSankeyModel (shared by personal + household CashflowSankey)", () => {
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

  it("adds shortfall on the left feeding the hub when leftover is negative", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Salary", amountMinor: "100000" }],
      expenses: [{ label: "Rent", amountMinor: "250000" }],
      leftoverMinor: "-150000",
    });

    expect(model).not.toBeNull();
    const shortfall = model!.nodes.find((n) => n.kind === "shortfall");
    const hub = model!.nodes.find((n) => n.kind === "hub");
    expect(shortfall).toBeDefined();
    expect(shortfall!.side).toBe("left");
    expect(shortfall!.name).toBe("Shortfall");
    expect(shortfall!.id).toBe("left:shortfall");
    expect(
      model!.links.some(
        (l) => l.sourceId === shortfall!.id && l.targetId === hub!.id,
      ),
    ).toBe(true);
    expect(model!.nodes.some((n) => n.kind === "leftover")).toBe(false);
    expect(model!.nodes.some((n) => n.side === "right" && n.kind === "shortfall")).toBe(
      false,
    );
  });

  it("conserves hub mass in a shortfall month (income + shortfall = expenses)", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Salary", amountMinor: "100000" }],
      expenses: [
        { label: "Rent", amountMinor: "200000" },
        { label: "Food", amountMinor: "50000" },
      ],
      leftoverMinor: "-150000",
    });

    expect(model).not.toBeNull();
    const hub = model!.nodes.find((n) => n.kind === "hub")!;
    const inbound = model!.links
      .filter((l) => l.targetId === hub.id)
      .reduce((sum, l) => sum + l.value, 0);
    const outbound = model!.links
      .filter((l) => l.sourceId === hub.id)
      .reduce((sum, l) => sum + l.value, 0);

    expect(inbound).toBe(250000);
    expect(outbound).toBe(250000);
    expect(inbound).toBe(outbound);
  });

  it("conserves hub mass in a leftover month (expenses + leftover = income)", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Salary", amountMinor: "500000" }],
      expenses: [{ label: "Rent", amountMinor: "200000" }],
      leftoverMinor: "300000",
    });

    expect(model).not.toBeNull();
    const hub = model!.nodes.find((n) => n.kind === "hub")!;
    const inbound = model!.links
      .filter((l) => l.targetId === hub.id)
      .reduce((sum, l) => sum + l.value, 0);
    const outbound = model!.links
      .filter((l) => l.sourceId === hub.id)
      .reduce((sum, l) => sum + l.value, 0);
    const leftover = model!.nodes.find((n) => n.kind === "leftover");

    expect(leftover!.side).toBe("right");
    expect(inbound).toBe(500000);
    expect(outbound).toBe(500000);
  });

  it("omits leftover and shortfall on break-even", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Salary", amountMinor: "200000" }],
      expenses: [{ label: "Rent", amountMinor: "200000" }],
      leftoverMinor: "0",
    });

    expect(model).not.toBeNull();
    expect(model!.nodes.some((n) => n.kind === "leftover")).toBe(false);
    expect(model!.nodes.some((n) => n.kind === "shortfall")).toBe(false);
  });

  it("shows expenses-only shortfall on the left equal to total expenses", () => {
    const model = buildSankeyModel({
      incomes: [],
      expenses: [{ label: "Rent", amountMinor: "250000" }],
      leftoverMinor: "-250000",
    });

    expect(model).not.toBeNull();
    const shortfall = model!.nodes.find((n) => n.kind === "shortfall")!;
    const hub = model!.nodes.find((n) => n.kind === "hub")!;
    expect(shortfall.side).toBe("left");
    expect(shortfall.amountMinor).toBe(250000n);
    expect(
      model!.links.some(
        (l) => l.sourceId === shortfall.id && l.targetId === hub.id && l.value === 250000,
      ),
    ).toBe(true);
    expect(model!.nodes.filter((n) => n.kind === "income")).toHaveLength(0);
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

  it("keeps shortfall labels inside chart padding on the left", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Salary", amountMinor: "100000" }],
      expenses: [{ label: "Rent", amountMinor: "400000" }],
      leftoverMinor: "-300000",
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

  it("sizes left and right pads so long settlement labels stay inside the SVG", () => {
    const left = "Settlements received — Flat";
    const right = "Settlements paid — House";
    const pads = sideLabelPads({ left: [left], right: [right] });
    expect(pads.left).toBeGreaterThan(LABEL_PAD);
    expect(pads.right).toBeGreaterThan(LABEL_PAD);
    expect(pads.left).toBeGreaterThanOrEqual(
      estimateLabelWidth(left) + LABEL_GAP + LABEL_EDGE,
    );
    expect(pads.right).toBeGreaterThanOrEqual(
      estimateLabelWidth(right) + LABEL_GAP + LABEL_EDGE,
    );
    const width = svgWidthForPads(pads);
    expect(width).toBe(pads.left + innerSankeyWidth() + pads.right);
    expect(width).toBeGreaterThan(CHART_WIDTH);
  });

  it("places settlement received on the left and settlement paid on the right", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Settlements received — Flat", amountMinor: "50" }],
      expenses: [{ label: "Settlements paid — House", amountMinor: "30" }],
      leftoverMinor: "20",
    });

    expect(model).not.toBeNull();
    const received = model!.nodes.find((n) => n.name === "Settlements received — Flat");
    const paid = model!.nodes.find((n) => n.name === "Settlements paid — House");
    const leftover = model!.nodes.find((n) => n.kind === "leftover");

    expect(received?.kind).toBe("income");
    expect(received?.side).toBe("left");
    expect(paid?.kind).toBe("expense");
    expect(paid?.side).toBe("right");
    expect(leftover?.side).toBe("right");
  });

  it("places leftover on the right when leftoverMinor is positive with settlements", () => {
    const model = buildSankeyModel({
      incomes: [
        { label: "Salary", amountMinor: "80" },
        { label: "Settlements received — Flat", amountMinor: "20" },
      ],
      expenses: [{ label: "Food", amountMinor: "10" }],
      leftoverMinor: "90",
    });

    expect(model).not.toBeNull();
    expect(model!.nodes.find((n) => n.kind === "leftover")?.side).toBe("right");
    expect(model!.nodes.some((n) => n.kind === "shortfall")).toBe(false);
  });

  it("places shortfall on the left when leftoverMinor is negative with settlements", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Settlements received — Flat", amountMinor: "50" }],
      expenses: [{ label: "Groceries", amountMinor: "100" }],
      leftoverMinor: "-50",
    });

    expect(model).not.toBeNull();
    expect(model!.nodes.find((n) => n.kind === "shortfall")?.side).toBe("left");
    expect(model!.nodes.some((n) => n.kind === "leftover")).toBe(false);
  });

  it("conserves hub mass when settlement nodes are present", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Settlements received — Flat", amountMinor: "50" }],
      expenses: [{ label: "Groceries", amountMinor: "100" }],
      leftoverMinor: "-50",
    });

    expect(model).not.toBeNull();
    const hub = model!.nodes.find((n) => n.kind === "hub")!;
    const inbound = model!.links
      .filter((l) => l.targetId === hub.id)
      .reduce((sum, l) => sum + l.value, 0);
    const outbound = model!.links
      .filter((l) => l.sourceId === hub.id)
      .reduce((sum, l) => sum + l.value, 0);

    expect(inbound).toBe(outbound);
    expect(inbound).toBe(100);
  });

  it("keeps a 1 minor-unit settlement node (not dropped)", () => {
    const model = buildSankeyModel({
      incomes: [{ label: "Settlements received — Flat", amountMinor: "1" }],
      expenses: [],
      leftoverMinor: "1",
    });

    expect(model).not.toBeNull();
    const received = model!.nodes.find((n) => n.name === "Settlements received — Flat");
    expect(received).toBeDefined();
    expect(received!.amountMinor).toBe(1n);
    expect(received!.side).toBe("left");
  });
});

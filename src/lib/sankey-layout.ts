/**
 * Pure Sankey graph model for cashflow overview (FR-001, FR-002, FR-003).
 * Layout positions are synthetic for label-bound testing; d3-sankey refines in the UI.
 */

export const CHART_WIDTH = 720;
export const CHART_HEIGHT = 320;
/** Minimum inset for the node band when labels are short. */
export const LABEL_PAD = 80;
/** Gap between a node rect and its label (must match CashflowSankey). */
export const LABEL_GAP = 10;
/** Extra pixels between the label’s outer edge and the SVG viewBox. */
export const LABEL_EDGE = 8;

/** Estimated pixels per character for 11px labels (SC-002). */
export const LABEL_CHAR_WIDTH = 7.5;

export type SankeyNodeKind = "income" | "hub" | "expense" | "leftover" | "shortfall";

export type SankeyNodeSide = "left" | "middle" | "right";

export type SankeyCashflowInput = {
  incomes: { label: string; amountMinor: string }[];
  expenses: { label: string; amountMinor: string }[];
  leftoverMinor: string;
};

export type SankeyModelNode = {
  id: string;
  name: string;
  kind: SankeyNodeKind;
  side: SankeyNodeSide;
  amountMinor: bigint;
  labelX: number;
  labelAnchor: "start" | "end";
};

export type SankeyModelLink = {
  sourceId: string;
  targetId: string;
  value: number;
};

export type SankeyModel = {
  nodes: SankeyModelNode[];
  links: SankeyModelLink[];
};

export type LabelBounds = {
  nodeId: string;
  left: number;
  right: number;
};

const HUB_ID = "hub:cashflow";

function linkValue(amountMinor: string): number {
  try {
    const value = BigInt(amountMinor);
    if (value <= 0n) return 0;
    // Scale via bigint so values near 2^53 stay ordered for layout ratios.
    if (value <= BigInt(Number.MAX_SAFE_INTEGER)) {
      return Number(value);
    }
    return Number(value / 10000n);
  } catch {
    return 0;
  }
}

function labelXForSide(
  side: SankeyNodeSide,
  name = "",
): { x: number; anchor: "start" | "end" } {
  switch (side) {
    case "left": {
      // End-anchored: keep the label's left edge at >= 0 inside the chart.
      const x = Math.max(LABEL_PAD, estimateLabelWidth(name));
      return { x, anchor: "end" };
    }
    case "middle":
      return { x: CHART_WIDTH / 2, anchor: "start" };
    case "right": {
      const w = estimateLabelWidth(name);
      const x = Math.min(CHART_WIDTH - LABEL_PAD, CHART_WIDTH - w);
      return { x: Math.max(LABEL_PAD, x), anchor: "start" };
    }
  }
}

/**
 * Build nodes and links:
 * - leftover: incomes → Cashflow hub → expenses + leftover (right)
 * - shortfall: incomes + shortfall (left) → Cashflow hub → expenses
 */
export function buildSankeyModel(data: SankeyCashflowInput): SankeyModel | null {
  const nodes: SankeyModelNode[] = [];
  const links: SankeyModelLink[] = [];

  const hubPos = labelXForSide("middle", "Cashflow");
  nodes.push({
    id: HUB_ID,
    name: "Cashflow",
    kind: "hub",
    side: "middle",
    amountMinor: 0n,
    labelX: hubPos.x,
    labelAnchor: hubPos.anchor,
  });

  for (const [index, income] of data.incomes.entries()) {
    const value = linkValue(income.amountMinor);
    if (value <= 0) {
      continue;
    }
    const id = `income:${index}:${income.label}`;
    const pos = labelXForSide("left", income.label);
    nodes.push({
      id,
      name: income.label,
      kind: "income",
      side: "left",
      amountMinor: BigInt(income.amountMinor),
      labelX: pos.x,
      labelAnchor: pos.anchor,
    });
    links.push({ sourceId: id, targetId: HUB_ID, value });
  }

  const leftover = BigInt(data.leftoverMinor);
  if (leftover < 0n) {
    const shortfall = -leftover;
    const id = "left:shortfall";
    const pos = labelXForSide("left", "Shortfall");
    nodes.push({
      id,
      name: "Shortfall",
      kind: "shortfall",
      side: "left",
      amountMinor: shortfall,
      labelX: pos.x,
      labelAnchor: pos.anchor,
    });
    links.push({ sourceId: id, targetId: HUB_ID, value: Number(shortfall) });
  }

  for (const [index, expense] of data.expenses.entries()) {
    const value = linkValue(expense.amountMinor);
    if (value <= 0) {
      continue;
    }
    const id = `expense:${index}:${expense.label}`;
    const pos = labelXForSide("right", expense.label);
    nodes.push({
      id,
      name: expense.label,
      kind: "expense",
      side: "right",
      amountMinor: BigInt(expense.amountMinor),
      labelX: pos.x,
      labelAnchor: pos.anchor,
    });
    links.push({ sourceId: HUB_ID, targetId: id, value });
  }

  if (leftover > 0n) {
    const id = "right:leftover";
    const pos = labelXForSide("right", "Leftover");
    nodes.push({
      id,
      name: "Leftover",
      kind: "leftover",
      side: "right",
      amountMinor: leftover,
      labelX: pos.x,
      labelAnchor: pos.anchor,
    });
    links.push({ sourceId: HUB_ID, targetId: id, value: Number(leftover) });
  }

  if (links.length === 0) {
    return null;
  }

  return { nodes, links };
}

export function estimateLabelWidth(name: string): number {
  return name.length * LABEL_CHAR_WIDTH;
}

/** Horizontal insets so left/right labels fit beside the node band. */
export function sideLabelPads(labels: { left: string[]; right: string[] }): {
  left: number;
  right: number;
} {
  const needed = (names: string[]) => {
    const widest = names.reduce(
      (max, name) => Math.max(max, estimateLabelWidth(name)),
      0,
    );
    return Math.max(LABEL_PAD, widest + LABEL_GAP + LABEL_EDGE);
  };
  return { left: needed(labels.left), right: needed(labels.right) };
}

export function innerSankeyWidth(): number {
  return CHART_WIDTH - 2 * LABEL_PAD;
}

export function svgWidthForPads(pads: { left: number; right: number }): number {
  return pads.left + innerSankeyWidth() + pads.right;
}

/** Compute horizontal label span from anchor and estimated text width. */
export function computeLabelBounds(node: SankeyModelNode): LabelBounds {
  const width = estimateLabelWidth(node.name);
  if (node.labelAnchor === "end") {
    return { nodeId: node.id, left: node.labelX - width, right: node.labelX };
  }
  return { nodeId: node.id, left: node.labelX, right: node.labelX + width };
}

/**
 * Verify income labels respect left padding and right-side labels respect right padding.
 */
export function labelsWithinChartBounds(
  nodes: SankeyModelNode[],
  width: number = CHART_WIDTH,
  height: number = CHART_HEIGHT,
  padding: number = 0,
): boolean {
  void height;
  for (const node of nodes) {
    if (node.side === "middle") {
      continue;
    }
    const bounds = computeLabelBounds(node);
    if (bounds.left < padding || bounds.right > width - padding) {
      return false;
    }
  }
  return true;
}

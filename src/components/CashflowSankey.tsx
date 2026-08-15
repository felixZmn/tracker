"use client";

import { useMemo } from "react";
import {
  sankey as d3Sankey,
  sankeyLinkHorizontal,
  type SankeyLink,
  type SankeyNode,
} from "d3-sankey";
import { formatMoneyDisplay } from "@/src/lib/format-money";
import type { ApiCashflow } from "@/src/lib/api-client";
import {
  buildSankeyModel,
  CHART_HEIGHT,
  innerSankeyWidth,
  LABEL_GAP,
  sideLabelPads,
  svgWidthForPads,
  type SankeyNodeKind,
} from "@/src/lib/sankey-layout";

type CashflowSankeyProps = {
  data: ApiCashflow;
};

type NodeExtra = { id: string; name: string; kind: SankeyNodeKind };
type LinkExtra = { value: number };

type N = SankeyNode<NodeExtra, LinkExtra>;
type L = SankeyLink<NodeExtra, LinkExtra>;

function nodeFill(kind: SankeyNodeKind): string {
  switch (kind) {
    case "hub":
      return "#0071e3";
    case "leftover":
      return "#248a3d";
    case "shortfall":
      return "#bf4800";
    case "expense":
      return "#d70015";
    default:
      return "#1d1d1f";
  }
}

function linkStroke(sourceKind: SankeyNodeKind, targetKind: SankeyNodeKind): string {
  if (sourceKind === "shortfall" || targetKind === "shortfall") {
    return "rgba(191, 72, 0, 0.35)";
  }
  switch (targetKind) {
    case "leftover":
      return "rgba(36, 138, 61, 0.35)";
    case "expense":
      return "rgba(215, 0, 21, 0.22)";
    default:
      return "rgba(0, 113, 227, 0.28)";
  }
}

function isLeftNode(kind: SankeyNodeKind): boolean {
  return kind === "income" || kind === "shortfall";
}

export function CashflowSankey({ data }: CashflowSankeyProps) {
  const isEmpty =
    data.incomes.length === 0 &&
    data.expenses.length === 0 &&
    data.incomeTotalMinor === "0" &&
    data.expenseTotalMinor === "0";

  const graph = useMemo(() => {
    if (isEmpty) return null;

    const model = buildSankeyModel({
      incomes: data.incomes,
      expenses: data.expenses,
      leftoverMinor: data.leftoverMinor,
    });
    if (!model) return null;

    // When nodeId is set, d3-sankey resolves link source/target by that id
    // (string), not by array index — mixing the two throws "missing: N".
    const nodes: NodeExtra[] = model.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      kind: node.kind,
    }));
    const links = model.links
      .filter((link) => link.value > 0)
      .map((link) => ({
        source: link.sourceId,
        target: link.targetId,
        value: link.value,
      }));

    if (links.length === 0) return null;

    const pads = sideLabelPads({
      left: model.nodes.filter((n) => n.side === "left").map((n) => n.name),
      right: model.nodes.filter((n) => n.side === "right").map((n) => n.name),
    });
    const innerWidth = innerSankeyWidth();
    const width = svgWidthForPads(pads);

    const layout = d3Sankey<NodeExtra, LinkExtra>()
      .nodeWidth(14)
      .nodePadding(18)
      .nodeId((node) => node.id)
      .extent([
        [pads.left, 12],
        [pads.left + innerWidth, CHART_HEIGHT - 12],
      ]);

    try {
      const laidOut = layout({
        nodes: nodes.map((d) => ({ ...d })),
        links: links.map((d) => ({ ...d })),
      });
      return { ...laidOut, svgWidth: width };
    } catch {
      return null;
    }
  }, [data, isEmpty]);

  if (isEmpty || !graph) {
    return (
      <div className="flex h-64 flex-col items-center justify-center rounded-soft border border-dashed border-line bg-surface/60 px-6 text-center">
        <p className="font-[family-name:var(--font-display)] text-lg text-ink">
          No cashflow this month
        </p>
        <p className="mt-1 max-w-sm text-sm text-muted">
          Add an income or expense to see the Sankey overview for{" "}
          {data.yearMonth}.
        </p>
      </div>
    );
  }

  const path = sankeyLinkHorizontal();
  const leftoverNegative = BigInt(data.leftoverMinor) < 0n;
  const svgWidth = graph.svgWidth;

  return (
    <div className="overflow-x-auto rounded-soft border border-line bg-surface/80 p-3 shadow-soft">
      <svg
        viewBox={`0 0 ${svgWidth} ${CHART_HEIGHT}`}
        className="h-auto w-full min-w-[480px]"
        role="img"
        aria-label={`Cashflow Sankey for ${data.yearMonth}`}
      >
        <g>
          {(graph.links as L[]).map((link, i) => {
            const d = path(link as never) ?? "";
            const sourceKind = (link.source as N).kind;
            const targetKind = (link.target as N).kind;
            return (
              <path
                key={i}
                d={d}
                fill="none"
                stroke={linkStroke(sourceKind, targetKind)}
                strokeWidth={Math.max(1, link.width ?? 1)}
              />
            );
          })}
        </g>
        <g>
          {(graph.nodes as N[]).map((node, i) => {
            const x0 = node.x0 ?? 0;
            const x1 = node.x1 ?? 0;
            const y0 = node.y0 ?? 0;
            const y1 = node.y1 ?? 0;
            const left = isLeftNode(node.kind);
            const labelX = left
              ? x0 - LABEL_GAP
              : node.kind === "hub"
                ? (x0 + x1) / 2
                : x1 + LABEL_GAP;
            const anchor = left ? "end" : node.kind === "hub" ? "middle" : "start";
            return (
              <g key={i}>
                <rect
                  x={x0}
                  y={y0}
                  width={Math.max(1, x1 - x0)}
                  height={Math.max(1, y1 - y0)}
                  fill={nodeFill(node.kind)}
                  rx={2}
                />
                {node.kind !== "hub" ? (
                  <text
                    x={labelX}
                    y={(y0 + y1) / 2}
                    dy="0.35em"
                    textAnchor={anchor}
                    className="fill-ink"
                    style={{ fontSize: 11 }}
                  >
                    {node.name}
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="mt-3 flex flex-wrap gap-4 border-t border-line px-2 pt-3 text-xs text-muted">
        <span>
          Income{" "}
          <strong className="text-ink">
            {formatMoneyDisplay(data.incomeTotalMinor, data.currency)}
          </strong>
        </span>
        <span>
          Expenses{" "}
          <strong className="text-ink">
            {formatMoneyDisplay(data.expenseTotalMinor, data.currency)}
          </strong>
        </span>
        <span>
          {leftoverNegative ? "Shortfall" : "Leftover"}{" "}
          <strong className={leftoverNegative ? "text-[#bf4800]" : "text-ink"}>
            {formatMoneyDisplay(data.leftoverMinor, data.currency)}
          </strong>
        </span>
      </div>
    </div>
  );
}

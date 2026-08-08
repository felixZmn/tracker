"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  sankey as d3Sankey,
  sankeyLinkHorizontal,
  type SankeyGraph,
  type SankeyLink,
  type SankeyNode,
} from "d3-sankey";
import { formatMoneyDisplay } from "@/src/lib/format-money";
import type { ApiCashflow } from "@/src/lib/api-client";

type CashflowSankeyProps = {
  data: ApiCashflow;
};

type NodeExtra = { name: string; kind: "income" | "hub" | "expense" | "leftover" };
type LinkExtra = { value: number };

type N = SankeyNode<NodeExtra, LinkExtra>;
type L = SankeyLink<NodeExtra, LinkExtra>;

export function CashflowSankey({ data }: CashflowSankeyProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const width = 720;
  const height = 320;

  const isEmpty =
    data.incomes.length === 0 &&
    data.expenses.length === 0 &&
    data.incomeTotalMinor === "0" &&
    data.expenseTotalMinor === "0";

  const graph = useMemo(() => {
    if (isEmpty) return null;

    const nodes: NodeExtra[] = [];
    const links: { source: number; target: number; value: number }[] = [];

    const hubIndex = 0;
    nodes.push({ name: "Cashflow", kind: "hub" });

    data.incomes.forEach((n) => {
      const idx = nodes.length;
      nodes.push({ name: n.label, kind: "income" });
      const v = Number(n.amountMinor);
      if (v > 0) links.push({ source: idx, target: hubIndex, value: v });
    });

    data.expenses.forEach((n) => {
      const idx = nodes.length;
      nodes.push({ name: n.label, kind: "expense" });
      const v = Number(n.amountMinor);
      if (v > 0) links.push({ source: hubIndex, target: idx, value: v });
    });

    const leftover = BigInt(data.leftoverMinor);
    if (leftover > 0n) {
      const idx = nodes.length;
      nodes.push({ name: "Leftover", kind: "leftover" });
      links.push({ source: hubIndex, target: idx, value: Number(leftover) });
    } else if (leftover < 0n && data.incomes.length === 0) {
      // Deficit-only month: show expenses without income inflow if needed
    }

    // If no links (all zero), skip layout
    if (links.length === 0) return null;

    const layout = d3Sankey<NodeExtra, LinkExtra>()
      .nodeWidth(14)
      .nodePadding(18)
      .extent([
        [12, 12],
        [width - 12, height - 12],
      ]);

    const built: SankeyGraph<NodeExtra, LinkExtra> = layout({
      nodes: nodes.map((d) => ({ ...d })),
      links: links.map((d) => ({ ...d })),
    });

    return built;
  }, [data, isEmpty]);

  useEffect(() => {
    // Trigger paint when graph changes (SVG driven by React below).
  }, [graph]);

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

  return (
    <div className="overflow-x-auto rounded-soft border border-line bg-surface/80 p-3 shadow-soft">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full min-w-[480px]"
        role="img"
        aria-label={`Cashflow Sankey for ${data.yearMonth}`}
      >
        <g>
          {(graph.links as L[]).map((link, i) => {
            const d = path(link as never) ?? "";
            return (
              <path
                key={i}
                d={d}
                fill="none"
                stroke={
                  (link.target as N).kind === "leftover"
                    ? "rgba(36, 138, 61, 0.35)"
                    : (link.target as N).kind === "expense"
                      ? "rgba(215, 0, 21, 0.22)"
                      : "rgba(0, 113, 227, 0.28)"
                }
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
            const labelX = node.kind === "income" ? x0 - 6 : x1 + 6;
            const anchor = node.kind === "income" ? "end" : "start";
            const fill =
              node.kind === "hub"
                ? "#0071e3"
                : node.kind === "leftover"
                  ? "#248a3d"
                  : node.kind === "expense"
                    ? "#d70015"
                    : "#1d1d1f";
            return (
              <g key={i}>
                <rect
                  x={x0}
                  y={y0}
                  width={Math.max(1, x1 - x0)}
                  height={Math.max(1, y1 - y0)}
                  fill={fill}
                  rx={2}
                />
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
          Leftover{" "}
          <strong className="text-ink">
            {formatMoneyDisplay(data.leftoverMinor, data.currency)}
          </strong>
        </span>
      </div>
    </div>
  );
}

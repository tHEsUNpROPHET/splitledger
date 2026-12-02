"use client";

import { useState } from "react";
import { GitCompareArrows } from "lucide-react";
import type { MemberBalance, SimplifiedTransfer } from "@/lib/types";
import { formatMoney } from "@/lib/utils";

interface DebtGraphVisualizerProps {
  currency: string;
  balances: MemberBalance[];
  rawTransfers: SimplifiedTransfer[];
  simplifiedTransfers: SimplifiedTransfer[];
  transferReductionPct: number;
}

interface PositionedNode {
  memberId: string;
  name: string;
  netCents: number;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  textAnchor: "start" | "middle" | "end";
}

const SVG_W = 420;
const SVG_H = 280;
const CX = SVG_W / 2;
const CY = 140;
const RX = 122;
const RY = 84;
const NODE_R = 19;

function layoutNodes(balances: MemberBalance[]): PositionedNode[] {
  const n = balances.length;
  if (n === 0) return [];
  return balances.map((b, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = CX + RX * cos;
    const y = CY + RY * sin;
    const textAnchor: "start" | "middle" | "end" =
      cos > 0.35 ? "start" : cos < -0.35 ? "end" : "middle";
    const labelX = x + cos * (NODE_R + 9);
    const labelY = y + sin * (NODE_R + 13);
    return {
      memberId: b.memberId,
      name: b.name,
      netCents: b.netCents,
      x,
      y,
      labelX,
      labelY,
      textAnchor,
    };
  });
}

function buildCurvedEdge(
  from: PositionedNode,
  to: PositionedNode,
  curveAmount: number
): { path: string; midX: number; midY: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  // Trim start & end outside node radius
  const startX = from.x + ux * (NODE_R + 3);
  const startY = from.y + uy * (NODE_R + 3);
  const endX = to.x - ux * (NODE_R + 8);
  const endY = to.y - uy * (NODE_R + 8);

  // Perpendicular normal for gentle curve
  const nx = -uy;
  const ny = ux;
  const ctrlX = (startX + endX) / 2 + nx * curveAmount;
  const ctrlY = (startY + endY) / 2 + ny * curveAmount;

  // Quadratic Bezier midpoint at t = 0.5
  const midX = 0.25 * startX + 0.5 * ctrlX + 0.25 * endX;
  const midY = 0.25 * startY + 0.5 * ctrlY + 0.25 * endY;

  return {
    path: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
    midX,
    midY,
  };
}

interface GraphPanelProps {
  title: string;
  subtitle: string;
  badgeText: string;
  variant: "raw" | "simplified";
  currency: string;
  nodes: PositionedNode[];
  edges: SimplifiedTransfer[];
  hoveredMemberId: string | null;
  onHoverMember: (id: string | null) => void;
}

function GraphPanel({
  title,
  subtitle,
  badgeText,
  variant,
  currency,
  nodes,
  edges,
  hoveredMemberId,
  onHoverMember,
}: GraphPanelProps) {
  const nodeMap = new Map(nodes.map((n) => [n.memberId, n]));
  const markerId = variant === "raw" ? "sl-arrow-raw" : "sl-arrow-opt";
  const markerHiId = variant === "raw" ? "sl-arrow-raw-hi" : "sl-arrow-opt-hi";

  return (
    <div className="rounded-xl border border-[#222831] bg-[#0D0F12] p-4 flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-[#F3F5F8]">{title}</div>
          <div className="mt-0.5 text-[11px] text-[#7C8594]">{subtitle}</div>
        </div>
        <span
          className={`shrink-0 whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-[10px] ${
            variant === "simplified"
              ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-300"
              : "border-rose-500/25 bg-rose-500/10 text-rose-300"
          }`}
        >
          {badgeText}
        </span>
      </div>

      <div className="mt-2 w-full">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto max-h-[260px] select-none"
          role="img"
          aria-label={`${title} graph with ${edges.length} edges`}
        >
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path
                d="M 0 1.5 L 10 5 L 0 8.5 z"
                fill={variant === "raw" ? "#9F1239" : "#F59E0B"}
                fillOpacity={variant === "raw" ? 0.7 : 0.95}
              />
            </marker>
            <marker
              id={markerHiId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path
                d="M 0 1.5 L 10 5 L 0 8.5 z"
                fill={variant === "raw" ? "#FB7185" : "#34D399"}
              />
            </marker>
          </defs>

          {/* Subtle center ring guide */}
          <ellipse
            cx={CX}
            cy={CY}
            rx={RX}
            ry={RY}
            fill="none"
            stroke="#1C222B"
            strokeDasharray="3 4"
            strokeWidth="1"
          />

          {/* Directed Edges */}
          {edges.map((edge, idx) => {
            const from = nodeMap.get(edge.fromMemberId);
            const to = nodeMap.get(edge.toMemberId);
            if (!from || !to) return null;

            const isConnected =
              hoveredMemberId !== null &&
              (edge.fromMemberId === hoveredMemberId || edge.toMemberId === hoveredMemberId);
            const dimmed = hoveredMemberId !== null && !isConnected;

            const curveSign = idx % 2 === 0 ? 1 : -1;
            const curveMag = variant === "raw" ? 16 + (idx % 3) * 6 : 14;
            const { path, midX, midY } = buildCurvedEdge(from, to, curveSign * curveMag);

            const strokeColor =
              variant === "raw"
                ? isConnected
                  ? "#FB7185"
                  : "#E11D48"
                : isConnected
                  ? "#34D399"
                  : "#F59E0B";

            const strokeOpacity = dimmed
              ? 0.12
              : isConnected
                ? 1
                : variant === "raw"
                  ? 0.48
                  : 0.85;

            const showPill = variant === "simplified" || isConnected;

            return (
              <g key={`${edge.fromMemberId}-${edge.toMemberId}-${idx}`}>
                <path
                  d={path}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isConnected ? 2.4 : variant === "simplified" ? 2 : 1.35}
                  strokeOpacity={strokeOpacity}
                  strokeDasharray={variant === "raw" && !isConnected ? "4 3" : undefined}
                  markerEnd={`url(#${isConnected ? markerHiId : markerId})`}
                  className="transition-opacity duration-150"
                />
                {showPill && !dimmed && (
                  <g transform={`translate(${midX.toFixed(1)}, ${midY.toFixed(1)})`}>
                    <rect
                      x="-27"
                      y="-9"
                      width="54"
                      height="18"
                      rx="5"
                      fill="#10141A"
                      stroke={isConnected ? strokeColor : "#2A313D"}
                      strokeWidth="1"
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isConnected ? "#FFFFFF" : "#E2E8F0"}
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="600"
                    >
                      {formatMoney(edge.amountCents, currency)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Member Nodes */}
          {nodes.map((node) => {
            const isHovered = hoveredMemberId === node.memberId;
            const isCredit = node.netCents > 0;
            const isZero = node.netCents === 0;
            const ringColor = isZero
              ? "#475569"
              : isCredit
                ? "#10B981"
                : "#FB7185";
            const fillColor = isHovered ? "#1F2631" : "#141921";

            return (
              <g
                key={node.memberId}
                onMouseEnter={() => onHoverMember(node.memberId)}
                onMouseLeave={() => onHoverMember(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={NODE_R}
                  fill={fillColor}
                  stroke={ringColor}
                  strokeWidth={isHovered ? 2.5 : 1.75}
                />
                <text
                  x={node.x}
                  y={node.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#F3F5F8"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  {node.name.slice(0, 2).toUpperCase()}
                </text>
                <text
                  x={node.labelX}
                  y={node.labelY}
                  textAnchor={node.textAnchor}
                  dominantBaseline="central"
                  fill={isHovered ? "#FFFFFF" : "#949BA8"}
                  fontSize="10.5"
                  fontWeight={isHovered ? "600" : "500"}
                >
                  {node.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function DebtGraphVisualizer({
  currency,
  balances,
  rawTransfers,
  simplifiedTransfers,
  transferReductionPct,
}: DebtGraphVisualizerProps) {
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);

  if (balances.length < 2 || simplifiedTransfers.length === 0) {
    return null;
  }

  const nodes = layoutNodes(balances);

  return (
    <section className="rounded-xl border border-[#232830] bg-[#13171D] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F5F8]">
            <GitCompareArrows className="h-3.5 w-3.5 text-amber-400" />
            Before vs. After Debt Graph Visualizer
          </div>
          <p className="mt-0.5 text-[11px] text-[#7C8594]">
            Hover any member node to inspect how their pairwise IOUs collapse into minimal transfers
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span className="inline-flex items-center gap-1.5 text-[#949BA8]">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Gets back
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#949BA8]">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            Owes
          </span>
          {transferReductionPct > 0 && (
            <span className="shrink-0 whitespace-nowrap rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-amber-300">
              -{transferReductionPct}% fewer transfers
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <GraphPanel
          title="Before Simplification"
          subtitle="Raw net pairwise IOUs between individual members"
          badgeText={`${rawTransfers.length} raw IOU${rawTransfers.length === 1 ? "" : "s"}`}
          variant="raw"
          currency={currency}
          nodes={nodes}
          edges={rawTransfers}
          hoveredMemberId={hoveredMemberId}
          onHoverMember={setHoveredMemberId}
        />

        <GraphPanel
          title="After Min-Cash-Flow Engine"
          subtitle="Mathematically optimal transfers settling every balance"
          badgeText={`${simplifiedTransfers.length} optimal transfer${simplifiedTransfers.length === 1 ? "" : "s"}`}
          variant="simplified"
          currency={currency}
          nodes={nodes}
          edges={simplifiedTransfers}
          hoveredMemberId={hoveredMemberId}
          onHoverMember={setHoveredMemberId}
        />
      </div>
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";

import type { ExplainGraph } from "../../lib/symptom-checker/contracts";
import { cn } from "../../lib/ui/utils";

type NodeLayout = {
  id: string;
  label: string;
  group: "symptom" | "disease";
  is_target: boolean;
  is_matched: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
};

function truncateLabel(text: string, maxLen: number): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export function ExplainGraphView({
  explain,
  targetDiseaseName,
  onInspectSymptom,
}: Readonly<{
  explain: ExplainGraph;
  targetDiseaseName: string;
  onInspectSymptom?: (symptomName: string) => void;
}>) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const layout = useMemo(() => {
    const symptomNodes = explain.nodes.filter((n) => n.group === "symptom");
    const diseaseNodes = explain.nodes.filter((n) => n.group === "disease");
    const maxCount = Math.max(symptomNodes.length, diseaseNodes.length, 1);
    const width = 760;
    const height = Math.max(250, maxCount * 42 + 48);
    const padY = 28;
    const usableH = Math.max(120, height - padY * 2);

    const symptomPos: NodeLayout[] = symptomNodes.map((n, index) => {
      const step = symptomNodes.length > 1 ? usableH / (symptomNodes.length - 1) : 0;
      const centerY = symptomNodes.length === 1 ? height / 2 : padY + index * step;
      return {
        ...n,
        x: 20,
        y: centerY - 15,
        w: 224,
        h: 30,
      };
    });

    const diseasePos: NodeLayout[] = diseaseNodes.map((n, index) => {
      const step = diseaseNodes.length > 1 ? usableH / (diseaseNodes.length - 1) : 0;
      const centerY = diseaseNodes.length === 1 ? height / 2 : padY + index * step;
      return {
        ...n,
        x: 500,
        y: centerY - 17,
        w: 240,
        h: 34,
      };
    });

    const byId = new Map<string, NodeLayout>();
    for (const n of symptomPos) byId.set(n.id, n);
    for (const n of diseasePos) byId.set(n.id, n);

    return { width, height, symptomPos, diseasePos, byId };
  }, [explain]);

  if (explain.nodes.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        Select symptoms to view the bipartite symptom-to-condition evidence network for{" "}
        <span className="font-semibold text-foreground">{targetDiseaseName}</span>.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            <span>Matched symptom</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-slate-400" />
            <span>Additional evidence clue</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-600 dark:bg-amber-400" />
            <span>Focus condition ({targetDiseaseName})</span>
          </span>
        </div>
        <span className="font-mono text-[11px]">Hover any node to trace connections</span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border/75 bg-background/80 p-2 dark:bg-black/25">
        <svg
          aria-label={`Symptom-disease bipartite reasoning graph for ${targetDiseaseName}`}
          className="h-auto w-full min-w-[540px]"
          role="img"
          viewBox={`0 0 ${layout.width} ${layout.height}`}
        >
          {/* Curved bipartite edges */}
          {explain.edges.map((edge, idx) => {
            const src = layout.byId.get(edge.source);
            const dst = layout.byId.get(edge.target);
            if (!src || !dst) return null;

            const sx = src.x + src.w;
            const sy = src.y + src.h / 2;
            const tx = dst.x;
            const ty = dst.y + dst.h / 2;
            const cx = (sx + tx) / 2;
            const pathD = `M ${sx} ${sy} C ${cx} ${sy}, ${cx} ${ty}, ${tx} ${ty}`;

            const connectedToHover =
              hoveredNodeId === null ||
              hoveredNodeId === edge.source ||
              hoveredNodeId === edge.target;
            const isTargetEdge = dst.is_target;
            const isMatchedEdge = src.is_matched;

            let strokeColor = "rgba(100, 116, 139, 0.30)";
            let strokeWidth = 1.4;
            if (isTargetEdge && isMatchedEdge) {
              strokeColor = "rgba(5, 150, 105, 0.85)";
              strokeWidth = 2.6;
            } else if (isTargetEdge) {
              strokeColor = "rgba(217, 119, 6, 0.55)";
              strokeWidth = 1.8;
            } else if (isMatchedEdge) {
              strokeColor = "rgba(16, 185, 129, 0.45)";
              strokeWidth = 1.7;
            }

            return (
              <path
                d={pathD}
                fill="none"
                key={`${edge.source}-${edge.target}-${idx}`}
                opacity={connectedToHover ? 1 : 0.14}
                stroke={strokeColor}
                strokeWidth={strokeWidth}
              />
            );
          })}

          {/* Symptom column (left) */}
          {layout.symptomPos.map((node) => {
            const active = hoveredNodeId === node.id;
            return (
              <g
                className={cn(
                  "transition-opacity",
                  onInspectSymptom ? "cursor-pointer" : "cursor-default",
                )}
                key={node.id}
                onClick={() => onInspectSymptom?.(node.label)}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
              >
                <rect
                  className={cn(
                    node.is_matched
                      ? "fill-emerald-600/15 stroke-emerald-600 dark:fill-emerald-500/20 dark:stroke-emerald-400"
                      : "fill-card stroke-border",
                  )}
                  height={node.h}
                  rx={10}
                  strokeWidth={active ? 2.2 : 1.25}
                  width={node.w}
                  x={node.x}
                  y={node.y}
                />
                <circle
                  className={
                    node.is_matched ? "fill-emerald-600 dark:fill-emerald-400" : "fill-slate-400"
                  }
                  cx={node.x + 15}
                  cy={node.y + node.h / 2}
                  r={4.2}
                />
                <text
                  className={cn(
                    "text-[12px] font-medium select-none",
                    node.is_matched
                      ? "fill-emerald-950 dark:fill-emerald-100"
                      : "fill-foreground/85",
                  )}
                  dominantBaseline="central"
                  x={node.x + 27}
                  y={node.y + node.h / 2}
                >
                  {truncateLabel(node.label, 27)}
                </text>
              </g>
            );
          })}

          {/* Disease column (right) */}
          {layout.diseasePos.map((node) => {
            const active = hoveredNodeId === node.id;
            return (
              <g
                key={node.id}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
              >
                <rect
                  className={cn(
                    node.is_target
                      ? "fill-amber-500/15 stroke-amber-600 dark:fill-amber-500/20 dark:stroke-amber-400"
                      : "fill-card stroke-border",
                  )}
                  height={node.h}
                  rx={12}
                  strokeWidth={active || node.is_target ? 2.2 : 1.25}
                  width={node.w}
                  x={node.x}
                  y={node.y}
                />
                <circle
                  className={
                    node.is_target
                      ? "fill-amber-600 dark:fill-amber-400"
                      : "fill-indigo-500 dark:fill-indigo-400"
                  }
                  cx={node.x + 16}
                  cy={node.y + node.h / 2}
                  r={4.5}
                />
                <text
                  className={cn(
                    "text-[12.5px] select-none",
                    node.is_target
                      ? "fill-amber-950 font-bold dark:fill-amber-100"
                      : "fill-foreground font-medium",
                  )}
                  dominantBaseline="central"
                  x={node.x + 28}
                  y={node.y + node.h / 2}
                >
                  {truncateLabel(node.label, 28)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

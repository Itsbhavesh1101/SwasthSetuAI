"use client";

import Link from "next/link";

import { PRESSABLE } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import {
  FileTextIcon,
  JourneyIcon,
  PillIcon,
  ShieldAlertIcon,
  StethoscopeIcon,
} from "./plate-icons";

const VIEW = 400;
const RADIUS = 172;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const STROKE = 18;
const GAP = 10;
const ORBIT = (RADIUS / VIEW) * 100;
const SWEEP = 300 / 360;
const OPENING_START = 210 / 360;
const ARC = SWEEP * CIRCUMFERENCE;
const PIN_ROOM = 44;

export interface HealthPlateCounts {
  conditions: number;
  medicines: number;
  allergies: number;
  procedures: number;
  documents: number;
}

const SEGMENTS = [
  {
    key: "conditions" as const,
    label: "Conditions",
    href: "/history",
    stroke: "stroke-emerald-500 dark:stroke-emerald-400",
    tile: "bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300",
    Icon: StethoscopeIcon,
  },
  {
    key: "medicines" as const,
    label: "Medicines",
    href: "/history",
    stroke: "stroke-amber-400",
    tile: "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-300",
    Icon: PillIcon,
  },
  {
    key: "allergies" as const,
    label: "Allergies",
    href: "/history",
    stroke: "stroke-rose-400",
    tile: "bg-rose-100 text-rose-500 dark:bg-rose-950 dark:text-rose-300",
    Icon: ShieldAlertIcon,
  },
  {
    key: "documents" as const,
    label: "Documents",
    href: "/documents",
    stroke: "stroke-indigo-400",
    tile: "bg-indigo-100 text-indigo-500 dark:bg-indigo-950 dark:text-indigo-300",
    Icon: FileTextIcon,
  },
] as const;

export function HealthPlate({
  counts,
  className,
}: Readonly<{ counts: HealthPlateCounts; className?: string }>) {
  const activeSegments = SEGMENTS.filter((seg) => counts[seg.key] > 0);
  const totalItems =
    counts.conditions + counts.medicines + counts.allergies + counts.procedures + counts.documents;
  const activeSum = activeSegments.reduce((sum, seg) => sum + counts[seg.key], 0);
  const scale = Math.max(activeSum, 1);

  type RenderedSegment = (typeof SEGMENTS)[number] & {
    hasPin: boolean;
    dashes: string;
    offset: number;
    left: string;
    top: string;
    delay: string;
  };

  const { segments: renderedSegments } = activeSegments.reduce<{
    cursor: number;
    segments: RenderedSegment[];
  }>(
    (acc, seg, index) => {
      const value = counts[seg.key];
      const start = acc.cursor / scale;
      const share = value / scale;
      const angle = (OPENING_START + (start + share / 2) * SWEEP) * 2 * Math.PI;
      acc.segments.push({
        ...seg,
        hasPin: share * ARC >= PIN_ROOM,
        dashes: `${Math.max(share * ARC - GAP - STROKE, 0.01)} ${CIRCUMFERENCE}`,
        offset: -(start * ARC + (GAP + STROKE) / 2),
        left: `${50 + ORBIT * Math.sin(angle)}%`,
        top: `${50 - ORBIT * Math.cos(angle)}%`,
        delay: `${Math.min(index, 6) * 90}ms`,
      });
      acc.cursor += value;
      return acc;
    },
    { cursor: 0, segments: [] },
  );

  return (
    <div className={cn("@container relative aspect-square", className)}>
      {/* Ceramic shadow beneath plate */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[2%] top-[50%] -bottom-[11%] rounded-[50%] bg-radial-[closest-side] from-black/25 from-50% to-transparent dark:from-black/75"
      />
      {/* Sculpted Plate base */}
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.08),0_8px_16px_-6px_rgb(0_0_0/0.14)] ring-1 ring-black/[0.04] inset-shadow-[0_-10px_24px_rgb(0_0_0/0.035)] dark:bg-neutral-800 dark:shadow-none dark:ring-white/[0.08] dark:inset-shadow-[0_1px_0_rgb(255_255_255/0.08)]"
      />
      {/* SVG Glazed Ring Arcs */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full rotate-[120deg]"
        viewBox={`0 0 ${VIEW} ${VIEW}`}
      >
        <circle
          className="stroke-neutral-100 dark:stroke-neutral-700/60"
          cx={VIEW / 2}
          cy={VIEW / 2}
          fill="none"
          r={RADIUS}
          strokeDasharray={`${ARC - STROKE} ${CIRCUMFERENCE}`}
          strokeDashoffset={-STROKE / 2}
          strokeLinecap="round"
          strokeWidth={STROKE}
        />
        {renderedSegments.map(({ key, stroke, dashes, offset, delay }) => (
          <circle
            className={cn("plate-fade", stroke)}
            cx={VIEW / 2}
            cy={VIEW / 2}
            fill="none"
            key={key}
            r={RADIUS}
            strokeDasharray={dashes}
            strokeDashoffset={offset}
            strokeLinecap="round"
            strokeWidth={STROKE}
            style={{ animationDelay: delay }}
          />
        ))}
      </svg>

      {/* Recessed Center Dial */}
      <Link
        aria-label="Review health record details"
        className={cn(
          "absolute inset-[22%] flex flex-col items-center justify-center rounded-full bg-neutral-50 text-center inset-shadow-[0_3px_10px_rgb(0_0_0/0.07)] transition-[scale,background-color] duration-200 ease-out hover:bg-neutral-100/80 active:scale-[0.97] dark:bg-neutral-900/75 dark:inset-shadow-[0_3px_12px_rgb(0_0_0/0.5)] dark:hover:bg-neutral-900",
          PRESSABLE,
        )}
        href="/history"
      >
        <span className="text-[max(0.7rem,3.6cqw)] font-medium text-muted-foreground">
          Record overview
        </span>
        <span className="font-display-sn mt-[0.5cqw] text-[13cqw] leading-none font-extrabold tracking-[-0.03em] text-foreground tabular-nums">
          {totalItems}
        </span>
        <span className="mt-[1cqw] text-[max(0.7rem,3.6cqw)] font-semibold text-emerald-700 dark:text-emerald-400">
          {totalItems === 1 ? "saved item" : "saved items"}
        </span>
        <span className="mt-[3cqw] flex items-center gap-[2.5cqw] text-[max(0.65rem,3.2cqw)] font-semibold text-foreground/80 tabular-nums">
          <span className="flex items-center gap-[0.7cqw]">
            <StethoscopeIcon className="size-[max(0.7rem,3.4cqw)] text-emerald-600 dark:text-emerald-400" />
            {counts.conditions}
          </span>
          <span className="flex items-center gap-[0.7cqw]">
            <PillIcon className="size-[max(0.7rem,3.4cqw)] text-amber-500" />
            {counts.medicines}
          </span>
          <span className="flex items-center gap-[0.7cqw]">
            <FileTextIcon className="size-[max(0.7rem,3.4cqw)] text-indigo-500" />
            {counts.documents}
          </span>
        </span>
      </Link>

      {/* Orbiting Category Pins */}
      {renderedSegments.map(
        ({ key, label, href, hasPin, tile, Icon, left, top, delay }) =>
          hasPin && (
            <span className="absolute -translate-1/2" key={key} style={{ left, top }}>
              <Link
                aria-label={`${label}: ${counts[key]}`}
                className={cn(
                  "plate-pin-in flex size-[max(2.25rem,12cqw)] overflow-hidden rounded-full bg-white shadow-[0_4px_10px_-4px_rgb(0_0_0/0.35)] ring-[3px] ring-white transition-[scale] duration-150 ease-out hover:scale-110 active:scale-95 dark:bg-neutral-800 dark:ring-neutral-800",
                  PRESSABLE,
                )}
                href={href}
                style={{ animationDelay: delay }}
                title={`${label}: ${counts[key]}`}
              >
                <span className={cn("flex size-full items-center justify-center", tile)}>
                  <Icon className="size-[48%]" />
                </span>
              </Link>
            </span>
          ),
      )}

      {/* Bottom Floating Action Pill matching Plate's Snap-to-Track button */}
      <Link
        className={cn(
          "font-display-sn absolute top-full left-1/2 flex h-[max(2.85rem,12.5cqw)] -translate-1/2 items-center gap-[2cqw] rounded-full bg-foreground pr-[5cqw] pl-[4cqw] text-[max(0.875rem,4cqw)] font-bold whitespace-nowrap text-background shadow-[0_12px_24px_-10px_rgb(0_0_0/0.55)] transition-[scale,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.97]",
          PRESSABLE,
        )}
        href="/encounter"
      >
        <JourneyIcon className="size-[max(1.1rem,5cqw)] text-emerald-400 dark:text-emerald-500" />
        <span>Health journey</span>
      </Link>
    </div>
  );
}

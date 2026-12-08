import type { ReactNode } from "react";

import { cn } from "../../lib/ui/utils";

export function ProgressRing({
  value,
  size = 64,
  strokeWidth = 6,
  indicatorClassName = "stroke-emerald-500",
  trackClassName = "stroke-foreground/10 dark:stroke-white/15",
  children,
}: Readonly<{
  value: number;
  size?: number;
  strokeWidth?: number;
  indicatorClassName?: string;
  trackClassName?: string;
  children?: ReactNode;
}>) {
  const clamped = Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), 1);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped);

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg aria-hidden="true" className="-rotate-90" height={size} width={size}>
        <circle
          className={cn("fill-none", trackClassName)}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
        />
        <circle
          className={cn(
            "fill-none transition-[stroke-dashoffset] duration-300 ease-out",
            indicatorClassName,
          )}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
        />
      </svg>
      {children ? (
        <span className="absolute inset-0 flex items-center justify-center">{children}</span>
      ) : null}
    </span>
  );
}

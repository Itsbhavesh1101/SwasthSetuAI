"use client";

import { memo, type PointerEvent, useLayoutEffect, useRef, useState } from "react";

import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { MinusIcon, PlusIcon } from "../plate-icons";

const TICK = 10;

const STEPPER = cn(
  "absolute bottom-0 flex size-9 items-center justify-center rounded-full bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08),0_4px_10px_-4px_rgb(0_0_0/0.2)] transition-[scale] duration-150 ease-out active:scale-90 dark:bg-neutral-700",
  PRESSABLE,
);

const Ticks = memo(function Ticks({
  count,
  major,
  min,
  step,
}: {
  count: number;
  major: number;
  min: number;
  step: number;
}) {
  const majorCenti = Math.round(major * 100);
  return (
    <>
      {Array.from({ length: count + 1 }, (_, tick) => {
        const value = Number((min + tick * step).toFixed(2));
        const isMajor = Math.round(value * 100) % majorCenti === 0;

        return (
          <span
            className="relative flex h-full w-2.5 shrink-0 snap-center items-end justify-center"
            key={tick}
          >
            <span
              className={cn(
                "w-[1.5px] rounded-full",
                isMajor ? "h-6 bg-foreground/45" : "h-3.5 bg-foreground/20",
              )}
            />
            {isMajor ? (
              <span className="absolute top-0 text-[0.6875rem] font-medium text-muted-foreground tabular-nums">
                {value}
              </span>
            ) : null}
          </span>
        );
      })}
    </>
  );
});

export function MeasurementRuler({
  decreaseLabel,
  increaseLabel,
  min,
  max,
  step,
  start,
  value,
  onChange,
}: Readonly<{
  decreaseLabel: string;
  increaseLabel: string;
  min: number;
  max: number;
  step: number;
  start: number;
  value: number | null;
  onChange: (value: number) => void;
}>) {
  const track = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const suppressScrollUntil = useRef(0);
  const lastCommittedRef = useRef<number | null>(value);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const count = Math.round((max - min) / step);
  const major = step < 1 ? 5 : max - min > 60 ? 10 : 5;
  const shown = Math.min(Math.max(value ?? start, min), max);
  const index = Math.round((shown - min) / step);

  useLayoutEffect(() => {
    const element = track.current;
    if (!element) return;

    const changedExternally = value !== lastCommittedRef.current;
    if (changedExternally) {
      lastCommittedRef.current = value;
      // Typing in the external numeric input must not trigger ruler scroll feedback loops.
      touched.current = false;
      suppressScrollUntil.current = performance.now() + 260;
    }

    if (!drag.current && Math.round(element.scrollLeft / TICK) !== index) {
      suppressScrollUntil.current = performance.now() + 260;
      element.scrollLeft = index * TICK;
    }
  }, [index, value]);

  const commit = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), count);
    const computed = Number((min + clamped * step).toFixed(2));
    lastCommittedRef.current = computed;
    onChange(computed);
  };

  const stepBy = (by: number) => {
    touched.current = true;
    suppressScrollUntil.current = performance.now() + 260;
    commit(index + by);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const element = event.currentTarget;
    drag.current = null;
    setIsDragging(false);
    element.scrollTo({
      left: Math.round(element.scrollLeft / TICK) * TICK,
      behavior: "smooth",
    });
  };

  return (
    <div className="relative min-w-0 w-full max-w-full overflow-hidden">
      <div
        aria-label={`Interactive slider (${min} to ${max})`}
        aria-valuemax={max}
        aria-valuemin={min}
        aria-valuenow={value ?? undefined}
        className={cn(
          "no-scrollbar flex h-14 w-full items-end overflow-x-auto overscroll-x-contain px-[calc(50%-5px)] outline-none select-none [mask-image:linear-gradient(to_right,transparent,black_22%,black_78%,transparent)] focus-visible:[&+span]:bg-emerald-400",
          isDragging ? "cursor-grabbing snap-none" : "cursor-grab snap-x snap-mandatory",
        )}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowUp") {
            event.preventDefault();
            stepBy(1);
          }
          if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
            event.preventDefault();
            stepBy(-1);
          }
        }}
        onPointerCancel={endDrag}
        onPointerDown={(event) => {
          touched.current = true;
          suppressScrollUntil.current = 0;
          if (event.pointerType !== "mouse" || event.button !== 0) return;
          drag.current = { x: event.clientX, left: event.currentTarget.scrollLeft };
          event.currentTarget.setPointerCapture(event.pointerId);
          setIsDragging(true);
        }}
        onPointerMove={(event) => {
          if (drag.current) {
            event.currentTarget.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
          }
        }}
        onPointerUp={endDrag}
        onScroll={(event) => {
          if (!touched.current || performance.now() < suppressScrollUntil.current) return;
          const next = Math.round(event.currentTarget.scrollLeft / TICK);
          if (next !== index || value === null) {
            commit(next);
          }
        }}
        onWheel={() => {
          touched.current = true;
          suppressScrollUntil.current = 0;
        }}
        ref={track}
        role="slider"
        tabIndex={0}
      >
        <Ticks count={count} major={major} min={min} step={step} />
      </div>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute bottom-0 left-1/2 h-9 w-[3px] -translate-x-1/2 rounded-full transition-colors duration-150 ease-out",
          value === null ? "bg-foreground/30" : "bg-emerald-500",
        )}
      />
      <button
        aria-label={decreaseLabel}
        className={cn(STEPPER, "left-0")}
        onClick={() => stepBy(-1)}
        type="button"
      >
        <MinusIcon className="size-4" />
      </button>
      <button
        aria-label={increaseLabel}
        className={cn(STEPPER, "right-0")}
        onClick={() => stepBy(1)}
        type="button"
      >
        <PlusIcon className="size-4" />
      </button>
    </div>
  );
}

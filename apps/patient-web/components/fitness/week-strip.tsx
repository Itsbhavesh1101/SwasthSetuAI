"use client";

import { useMemo } from "react";

import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";

function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function WeekStrip({
  selectedDate,
  today,
  loggedDates,
  onSelectDate,
}: Readonly<{
  selectedDate: string;
  today: string;
  loggedDates: string[];
  onSelectDate: (date: string) => void;
}>) {
  const loggedSet = useMemo(() => new Set(loggedDates), [loggedDates]);

  const days = useMemo(() => {
    const items: Array<{
      iso: string;
      weekday: string;
      dayNum: string;
      isToday: boolean;
      isSelected: boolean;
      hasLogs: boolean;
      isFuture: boolean;
    }> = [];
    for (let offset = -5; offset <= 1; offset += 1) {
      const iso = shiftDate(selectedDate, offset);
      const [y, m, d] = iso.split("-").map(Number);
      const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
      items.push({
        iso,
        weekday: dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
        dayNum: String(dt.getUTCDate()),
        isToday: iso === today,
        isSelected: iso === selectedDate,
        hasLogs: loggedSet.has(iso),
        isFuture: iso > today,
      });
    }
    return items;
  }, [loggedSet, selectedDate, today]);

  return (
    <div
      aria-label="Logbook week calendar"
      className="grid grid-cols-7 gap-1.5 rounded-3xl bg-card p-2.5 shadow-xs ring-1 ring-border/60 sm:gap-2 sm:p-3"
      role="group"
    >
      {days.map((day) => (
        <button
          aria-current={day.isSelected ? "date" : undefined}
          className={cn(
            "flex flex-col items-center justify-center gap-1 rounded-2xl py-2.5 text-center transition-all duration-150",
            PRESSABLE,
            day.isSelected
              ? "bg-foreground text-background shadow-xs"
              : day.isToday
                ? "bg-emerald-500/12 text-emerald-900 ring-1 ring-emerald-500/30 hover:bg-emerald-500/20 dark:text-emerald-200"
                : day.isFuture
                  ? "text-muted-foreground/50 hover:bg-muted/50"
                  : "text-foreground hover:bg-muted",
          )}
          key={day.iso}
          onClick={() => onSelectDate(day.iso)}
          type="button"
        >
          <span className="text-[11px] font-medium tracking-wide uppercase opacity-75">
            {day.weekday}
          </span>
          <span className="font-display-sn text-base font-bold tabular-nums">{day.dayNum}</span>
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full transition-opacity",
              day.hasLogs
                ? day.isSelected
                  ? "bg-emerald-400 opacity-100"
                  : "bg-emerald-500 opacity-100"
                : "opacity-0",
            )}
          />
        </button>
      ))}
    </div>
  );
}

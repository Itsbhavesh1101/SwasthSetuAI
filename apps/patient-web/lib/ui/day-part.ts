import { useSyncExternalStore } from "react";

export type DayPart = "morning" | "midday" | "evening" | "night";

export const DAY_PART_STARTS: { part: DayPart; hour: number }[] = [
  { part: "morning", hour: 5 },
  { part: "midday", hour: 11 },
  { part: "evening", hour: 16 },
  { part: "night", hour: 21 },
];

export function dayPartAt(hour: number): DayPart {
  const current = DAY_PART_STARTS.filter((entry) => hour >= entry.hour).at(-1);
  return current?.part ?? "night";
}

export function currentDayPart(): DayPart {
  return dayPartAt(new Date().getHours());
}

function subscribeDayPart(callback: () => void): () => void {
  const timer = window.setInterval(callback, 60_000);
  return () => window.clearInterval(timer);
}

export function useDayPart(): DayPart {
  return useSyncExternalStore(subscribeDayPart, currentDayPart, () => "midday");
}

export const DAYLIGHT: Record<DayPart, string> = {
  morning: "from-amber-200/70 via-rose-100/45 dark:from-amber-400/20 dark:via-rose-400/10",
  midday: "from-emerald-200/65 via-sky-100/45 dark:from-emerald-400/20 dark:via-sky-400/10",
  evening: "from-orange-200/70 via-pink-100/45 dark:from-orange-400/20 dark:via-pink-400/10",
  night: "from-indigo-200/70 via-sky-100/45 dark:from-indigo-400/25 dark:via-sky-400/10",
};

export const TABLE: Record<DayPart, { cloth: string; fade: string; greetingPrefix: string }> = {
  morning: {
    cloth: "bg-amber-50 dark:bg-[#1a1610]",
    fade: "from-amber-50 dark:from-[#1a1610]",
    greetingPrefix: "Good morning",
  },
  midday: {
    cloth: "bg-emerald-50 dark:bg-[#0f1813]",
    fade: "from-emerald-50 dark:from-[#0f1813]",
    greetingPrefix: "Good afternoon",
  },
  evening: {
    cloth: "bg-orange-50 dark:bg-[#1b1410]",
    fade: "from-orange-50 dark:from-[#1b1410]",
    greetingPrefix: "Good evening",
  },
  night: {
    cloth: "bg-indigo-50 dark:bg-[#111322]",
    fade: "from-indigo-50 dark:from-[#111322]",
    greetingPrefix: "Good night",
  },
};

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { FitnessEntry } from "../lib/fitness/contracts";
import type { TimelineItem, TimelineState } from "../lib/timeline/contracts";
import { MINT_PILL } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { usePatientWorkspace } from "./patient-workspace-provider";
import {
  ActivityIcon,
  ClockIcon,
  DropletIcon,
  FlameIcon,
  HeartPulseIcon,
  JourneyIcon,
  MicroscopeIcon,
  PillIcon,
  ShieldAlertIcon,
  StethoscopeIcon,
  UtensilsIcon,
} from "./plate-icons";
import {
  ErrorState,
  LoadingState,
  Panel,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
} from "./ui-primitives";

async function timelinePage(next?: string) {
  const response = await fetch(
    `/api/patient/timeline${next ? `?cursor=${encodeURIComponent(next)}` : ""}`,
    { cache: "no-store" },
  );
  return { response, body: (await response.json()) as TimelineState };
}

const TIMELINE_STYLE: Record<string, { Icon: typeof ClockIcon; tile: string; accent: string }> = {
  PROBLEM: {
    Icon: StethoscopeIcon,
    tile: "bg-emerald-100 dark:bg-emerald-500/15",
    accent: "text-emerald-600 dark:text-emerald-300",
  },
  MEDICATION: {
    Icon: PillIcon,
    tile: "bg-amber-100 dark:bg-amber-500/15",
    accent: "text-amber-600 dark:text-amber-300",
  },
  ALLERGY: {
    Icon: ShieldAlertIcon,
    tile: "bg-rose-100 dark:bg-rose-500/15",
    accent: "text-rose-500 dark:text-rose-300",
  },
  PROCEDURE: {
    Icon: HeartPulseIcon,
    tile: "bg-indigo-100 dark:bg-indigo-500/15",
    accent: "text-indigo-600 dark:text-indigo-300",
  },
  OBSERVATION: {
    Icon: ActivityIcon,
    tile: "bg-sky-100 dark:bg-sky-500/15",
    accent: "text-sky-600 dark:text-sky-300",
  },
  INVESTIGATION: {
    Icon: MicroscopeIcon,
    tile: "bg-teal-100 dark:bg-teal-500/15",
    accent: "text-teal-600 dark:text-teal-300",
  },
  "Health journey": {
    Icon: JourneyIcon,
    tile: "bg-emerald-100 dark:bg-emerald-500/15",
    accent: "text-emerald-700 dark:text-emerald-300",
  },
  "Fitness · Meal": {
    Icon: UtensilsIcon,
    tile: "bg-emerald-100 dark:bg-emerald-500/15",
    accent: "text-emerald-700 dark:text-emerald-300",
  },
  "Fitness · Exercise": {
    Icon: FlameIcon,
    tile: "bg-amber-100 dark:bg-amber-500/15",
    accent: "text-amber-600 dark:text-amber-300",
  },
  "Fitness · Hydration": {
    Icon: DropletIcon,
    tile: "bg-sky-100 dark:bg-sky-500/15",
    accent: "text-sky-600 dark:text-sky-300",
  },
  "Fitness · Check-in": {
    Icon: HeartPulseIcon,
    tile: "bg-indigo-100 dark:bg-indigo-500/15",
    accent: "text-indigo-600 dark:text-indigo-300",
  },
};

type DisplayTimelineItem = Omit<TimelineItem, "entryType"> & {
  entryType: TimelineItem["entryType"] | "OBSERVATION";
  href?: string;
};

function mapFitnessCategory(entryType: FitnessEntry["entry_type"]): string {
  switch (entryType) {
    case "food":
      return "Fitness · Meal";
    case "exercise":
      return "Fitness · Exercise";
    case "water":
      return "Fitness · Hydration";
    default:
      return "Fitness · Check-in";
  }
}

function summarizeFitnessEntry(entry: FitnessEntry): string {
  const parts: string[] = [];
  if (entry.calories !== null) parts.push(`${Math.round(entry.calories)} kcal`);
  if (entry.exercise_duration_minutes !== null)
    parts.push(`${entry.exercise_duration_minutes} min`);
  if (entry.water_ml !== null) parts.push(`${entry.water_ml} ml`);
  if (entry.steps !== null) parts.push(`${entry.steps} steps`);
  if (entry.sleep_hours !== null) parts.push(`${entry.sleep_hours}h sleep`);
  if (entry.glucose_value !== null) parts.push(`glucose ${entry.glucose_value}`);
  if (entry.weight_kg !== null) parts.push(`${entry.weight_kg} kg`);
  if (parts.length > 0) return parts.join(" · ");
  return entry.entry_type.replace("_", " ");
}

export function Timeline() {
  const workspace = usePatientWorkspace();
  const [items, setItems] = useState<TimelineItem[] | undefined>(
    () => workspace?.getCached<{ items: TimelineItem[]; nextCursor?: string }>("timeline")?.items,
  );
  const [cursor, setCursor] = useState<string | undefined>(
    () =>
      workspace?.getCached<{ items: TimelineItem[]; nextCursor?: string }>("timeline")?.nextCursor,
  );
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [includeFitness, setIncludeFitness] = useState(false);
  const [loadingFitness, setLoadingFitness] = useState(false);
  const [fitnessItems, setFitnessItems] = useState<DisplayTimelineItem[]>([]);

  async function load(next?: string) {
    const { response, body } = await timelinePage(next);
    if (response.status === 401 || body.state === "ANONYMOUS") return setAnonymous(true);
    if (!response.ok || body.state !== "AUTHENTICATED") return setFailed(true);
    setItems((current) => (next ? [...(current ?? []), ...body.items] : [...body.items]));
    setCursor(body.nextCursor);
    if (!next) {
      workspace?.setCached("timeline", { items: [...body.items], nextCursor: body.nextCursor });
    }
  }

  useEffect(() => {
    let active = true;
    void timelinePage().then(({ response, body }) => {
      if (!active) return;
      if (response.status === 401 || body.state === "ANONYMOUS") setAnonymous(true);
      else if (!response.ok || body.state !== "AUTHENTICATED") setFailed(true);
      else {
        setItems([...body.items]);
        setCursor(body.nextCursor);
        workspace?.setCached("timeline", { items: [...body.items], nextCursor: body.nextCursor });
      }
    });
    return () => {
      active = false;
    };
  }, [workspace]);

  if (anonymous)
    return (
      <Panel>
        <h2>Sign in to view your timeline</h2>
        <Link
          className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
          href="/login"
        >
          Sign in <span aria-hidden="true">→</span>
        </Link>
      </Panel>
    );
  if (failed) return <ErrorState onRetry={() => window.location.reload()} />;
  if (!items) return <LoadingState label="Building your medical timeline." />;

  async function toggleFitnessLogs() {
    if (includeFitness) {
      setIncludeFitness(false);
      return;
    }
    setIncludeFitness(true);
    if (fitnessItems.length > 0 || loadingFitness) return;
    setLoadingFitness(true);
    try {
      const response = await fetch("/api/patient/fitness/entries?limit=30", { cache: "no-store" });
      if (response.ok) {
        const body = (await response.json()) as { items?: FitnessEntry[] };
        const mapped: DisplayTimelineItem[] = (body.items ?? []).map((entry) => ({
          entryId: `fitness-${entry.entry_id}`,
          entryType: "OBSERVATION",
          occurredAt: entry.measured_at,
          category: mapFitnessCategory(entry.entry_type),
          label: entry.title,
          detail: summarizeFitnessEntry(entry),
          href: `/fitness/entries/${entry.entry_id}`,
        }));
        setFitnessItems(mapped);
      }
    } finally {
      setLoadingFitness(false);
    }
  }

  const combinedItems: DisplayTimelineItem[] = includeFitness
    ? [...items, ...fitnessItems].sort(
        (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
      )
    : items;

  const categories = Array.from(new Set(combinedItems.map((i) => i.category)));
  const visibleItems = combinedItems.filter((entry) =>
    filterCategory === "ALL" ? true : entry.category === filterCategory,
  );

  return (
    <section
      aria-labelledby="timeline-title"
      className="panel plate-rise space-y-5 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
    >
      <div className="history-header-actions flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2
            className="font-display-sn text-xl font-bold tracking-tight text-foreground"
            id="timeline-title"
          >
            Timeline entries
          </h2>
          {combinedItems.length > 0 ? (
            <span className={cn("rounded-full px-3 py-1 font-mono text-xs", MINT_PILL)}>
              {combinedItems.length} chronological events
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            aria-pressed={includeFitness}
            className={cn(
              "cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
              includeFitness
                ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                : "border-border bg-background text-foreground hover:bg-muted",
            )}
            disabled={loadingFitness}
            onClick={() => void toggleFitnessLogs()}
            type="button"
          >
            {loadingFitness
              ? "Loading fitness logs…"
              : includeFitness
                ? "Showing Fitness & Wellness logs"
                : "Include Fitness & Wellness logs"}
          </button>
          <Link
            className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
            href="/fitness"
          >
            Open Fitness Tracker &rarr;
          </Link>
        </div>
      </div>

      {combinedItems.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-muted/40 px-6 py-10 text-center ring-1 ring-border/50">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <ClockIcon className="size-7" />
          </span>
          <p className="m-0 max-w-sm text-sm text-muted-foreground">
            Your timeline will grow as you add history and complete health journeys.
          </p>
        </div>
      ) : (
        <>
          {categories.length > 1 ? (
            <div
              aria-label="Filter timeline events"
              className="flex flex-wrap gap-2"
              role="toolbar"
            >
              <button
                className={cn(
                  "cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                  filterCategory === "ALL"
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
                onClick={() => setFilterCategory("ALL")}
                type="button"
              >
                All <span className="ml-1 font-mono opacity-80">{combinedItems.length}</span>
              </button>
              {categories.map((cat) => {
                const active = filterCategory === cat;
                return (
                  <button
                    className={cn(
                      "cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                      active
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                        : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    key={cat}
                    onClick={() => setFilterCategory(cat)}
                    type="button"
                  >
                    {cat}{" "}
                    <span className="ml-1 font-mono opacity-80">
                      {combinedItems.filter((i) => i.category === cat).length}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <ol className="history-list timeline-list grid gap-3 p-0 list-none">
            {visibleItems.map((entry) => {
              const style = TIMELINE_STYLE[entry.category] ?? {
                Icon: ClockIcon,
                tile: "bg-muted",
                accent: "text-muted-foreground",
              };
              const Icon = style.Icon;

              return (
                <li
                  className="history-item flex items-start gap-3.5 rounded-3xl bg-background p-4 ring-1 ring-border/70 transition-colors hover:ring-emerald-500/40"
                  key={entry.entryId}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                      style.tile,
                    )}
                  >
                    <Icon className={cn("size-5", style.accent)} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                        {entry.category}
                      </p>
                      <time
                        className="font-mono text-xs text-muted-foreground tabular-nums"
                        dateTime={entry.occurredAt}
                      >
                        {new Date(entry.occurredAt).toLocaleString()}
                      </time>
                    </div>
                    <h3 className="m-0 text-base font-semibold tracking-tight text-foreground">
                      {entry.label}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                        {entry.detail.toLowerCase()}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {entry.detail.toLowerCase()}
                      </span>
                      {entry.href ? (
                        <Link
                          className="ml-auto text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                          href={entry.href}
                        >
                          View details &rarr;
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {cursor ? (
        <button
          className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
          disabled={loadingMore}
          onClick={async () => {
            setLoadingMore(true);
            await load(cursor);
            setLoadingMore(false);
          }}
          type="button"
        >
          {loadingMore ? "Loading…" : "Load earlier entries"}
        </button>
      ) : null}
    </section>
  );
}

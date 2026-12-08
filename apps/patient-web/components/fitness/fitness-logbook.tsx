"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import type { FitnessDayOverview, FitnessEntry } from "../../lib/fitness/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { usePatientWorkspace } from "../patient-workspace-provider";
import {
  ActivityIcon,
  CameraIcon,
  ChevronRightIcon,
  CoffeeIcon,
  DropletIcon,
  FlameIcon,
  FootprintsIcon,
  HeartPulseIcon,
  MoonIcon,
  PillIcon,
  PlusIcon,
  SparklesIcon,
  UtensilsIcon,
} from "../plate-icons";
import { ProgressRing } from "../ui/progress-ring";
import {
  ActionLink,
  ErrorState,
  LoadingState,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
  PageHeader,
  StatusBanner,
} from "../ui-primitives";
import { EntryDialog } from "./entry-dialog";
import { FitnessSubnav } from "./fitness-subnav";
import { CheckInSheet, WaterSheet } from "./water-and-checkin-sheets";
import { WeekStrip } from "./week-strip";

const MACROS = [
  {
    key: "protein" as const,
    field: "protein_grams" as const,
    label: "Protein",
    ring: "stroke-emerald-500",
    tile: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  {
    key: "carbs" as const,
    field: "carbs_grams" as const,
    label: "Carbs",
    ring: "stroke-amber-500",
    tile: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  {
    key: "fat" as const,
    field: "fat_grams" as const,
    label: "Fat",
    ring: "stroke-violet-500",
    tile: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  },
  {
    key: "fiber" as const,
    field: "fiber_grams" as const,
    label: "Fiber",
    ring: "stroke-sky-500",
    tile: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
] as const;

const SLEEP_LABEL: Record<number, string> = { 1: "Poor", 2: "Fair", 3: "Good" };
const STRESS_LABEL: Record<number, string> = { 1: "Calm", 2: "Moderate", 3: "High" };

function entryBadge(entry: FitnessEntry): string {
  switch (entry.entry_type) {
    case "food":
      return `${Math.round(entry.calories ?? 0)} kcal`;
    case "exercise":
      return `${entry.exercise_duration_minutes ?? 0} min`;
    case "water":
      return `+${entry.water_ml ?? 0} ml`;
    case "check_in":
      return entry.sleep_hours !== null ? `${entry.sleep_hours} h sleep` : "Check-in";
    case "glucose":
      return `${entry.glucose_value ?? "—"} ${String(entry.metadata.glucose_unit ?? "mg/dL")}`;
    case "insulin":
      return `${entry.insulin_units ?? 0} u`;
    case "meds":
      return entry.medication_dosage || "Medication";
    case "vitals": {
      const parts: string[] = [];
      if (entry.weight_kg !== null) parts.push(`${entry.weight_kg} kg`);
      if (entry.bp_systolic !== null && entry.bp_diastolic !== null) {
        parts.push(`${entry.bp_systolic}/${entry.bp_diastolic} mmHg`);
      }
      if (entry.a1c_value !== null) parts.push(`A1c ${entry.a1c_value}%`);
      return parts.join(" · ") || "Vitals";
    }
  }
}

function EntryIcon({ type }: Readonly<{ type: FitnessEntry["entry_type"] }>) {
  switch (type) {
    case "food":
      return <UtensilsIcon className="size-5 text-emerald-600 dark:text-emerald-400" />;
    case "exercise":
      return <ActivityIcon className="size-5 text-amber-600 dark:text-amber-400" />;
    case "water":
      return <DropletIcon className="size-5 text-sky-600 dark:text-sky-400" />;
    case "check_in":
      return <MoonIcon className="size-5 text-violet-600 dark:text-violet-400" />;
    case "meds":
      return <PillIcon className="size-5 text-teal-600 dark:text-teal-400" />;
    default:
      return <HeartPulseIcon className="size-5 text-rose-600 dark:text-rose-400" />;
  }
}

export function FitnessLogbook() {
  const workspace = usePatientWorkspace();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [overview, setOverview] = useState<FitnessDayOverview | null>(
    () => workspace?.getCached<FitnessDayOverview>("fitness:overview:today") ?? null,
  );
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);
  const [waterOpen, setWaterOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [entryDialogOpen, setEntryDialogOpen] = useState(false);

  const load = useCallback(
    async (dateOverride?: string | null) => {
      setFailed(false);
      try {
        const qs = dateOverride ? `?date=${encodeURIComponent(dateOverride)}` : "";
        const res = await fetch(`/api/patient/fitness/overview${qs}`, { cache: "no-store" });
        if (res.status === 401) {
          setAnonymous(true);
          return;
        }
        if (!res.ok) {
          setFailed(true);
          return;
        }
        const data = (await res.json()) as FitnessDayOverview;
        if (!dateOverride) {
          workspace?.setCached("fitness:overview:today", data);
          workspace?.invalidateCached("timeline");
        }
        setOverview(data);
        setAnonymous(false);
      } catch {
        setFailed(true);
      }
    },
    [workspace],
  );

  useEffect(() => {
    let active = true;
    const qs = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : "";
    void fetch(`/api/patient/fitness/overview${qs}`, { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setAnonymous(true);
          return;
        }
        if (!res.ok) {
          setFailed(true);
          return;
        }
        const data = (await res.json()) as FitnessDayOverview;
        if (!active) return;
        if (!selectedDate) {
          workspace?.setCached("fitness:overview:today", data);
        }
        setOverview(data);
        setAnonymous(false);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [selectedDate, workspace]);

  if (anonymous) {
    return (
      <div className="page-stack page-stack--narrow plate-rise">
        <PageHeader eyebrow="Fitness Tracker" title="Daily nutrition, fitness & wellness" />
        <StatusBanner title="Sign in to track your fitness and nutrition" tone="info">
          <p className="mb-4">
            Your meals, hydration, sleep, workouts, and calorie targets stay privately linked to
            your SwasthyaSetu account.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <ActionLink href="/login">Sign in</ActionLink>
            <ActionLink href="/register" variant="secondary">
              Create account
            </ActionLink>
          </div>
        </StatusBanner>
      </div>
    );
  }

  if (failed) return <ErrorState onRetry={() => void load(selectedDate)} />;
  if (!overview) return <LoadingState label="Loading your Fitness Tracker logbook" />;

  const goalCals = overview.metabolic.goals?.calories ?? null;
  const eatenCals = Math.round(overview.totals.calories);
  const dayLabel =
    overview.local_date === overview.today
      ? "Today's logbook"
      : new Date(`${overview.local_date}T00:00:00Z`).toLocaleDateString("en-US", {
          weekday: "long",
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        });

  return (
    <div className="page-stack plate-rise">
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className={cn(PLATE_SECONDARY_BUTTON, "gap-2")} href="/fitness/snap">
              <CameraIcon className="size-4" />
              <span>Scan meal</span>
            </Link>
            <button
              className={cn(PLATE_PRIMARY_BUTTON, "gap-2")}
              onClick={() => setEntryDialogOpen(true)}
              type="button"
            >
              <PlusIcon className="size-4" />
              <span>Log entry</span>
            </button>
          </div>
        }
        description="Track daily calories, macros, workouts, hydration, sleep, caffeine, and clinical vitals aligned with your SwasthyaSetu health record."
        eyebrow="SwasthyaSetu · Fitness Tracker"
        title="Fitness & Nutrition Logbook"
      />

      <FitnessSubnav clinicalContext={overview.clinical_context} />

      <WeekStrip
        loggedDates={overview.logged_dates}
        onSelectDate={(d) => setSelectedDate(d)}
        selectedDate={overview.local_date}
        today={overview.today}
      />

      {/* Calorie Goal Card */}
      <section
        aria-labelledby="calorie-goal-heading"
        className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60 sm:p-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-sm font-medium text-muted-foreground" id="calorie-goal-heading">
              Daily calorie balance
            </h2>
            <p className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="font-display-sn text-4xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-5xl">
                {eatenCals.toLocaleString()}
              </span>
              <span className="text-base text-muted-foreground tabular-nums">
                {goalCals ? `/ ${goalCals.toLocaleString()} kcal` : "kcal logged"}
              </span>
            </p>
            {overview.metabolic.tdee ? (
              <p className="text-xs text-muted-foreground">
                BMR {Math.round(overview.metabolic.bmr ?? 0)} kcal · TDEE{" "}
                {Math.round(overview.metabolic.tdee)} kcal ·{" "}
                <Link className="font-semibold text-primary underline" href="/fitness/tools">
                  {overview.profile.diet_preference.replace("_", " ")} plan
                </Link>
              </p>
            ) : null}
          </div>

          {goalCals ? (
            <ProgressRing size={88} strokeWidth={10} value={eatenCals / goalCals}>
              <FlameIcon className="size-6 text-emerald-600 dark:text-emerald-400" />
            </ProgressRing>
          ) : (
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <FlameIcon className="size-7" />
            </span>
          )}
        </div>

        {!goalCals ? (
          <Link
            className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-500/[0.08] px-4 py-3 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-500/25 transition-colors hover:bg-emerald-500/[0.15] dark:text-emerald-200"
            href="/profile"
          >
            <span>
              Add height, weight, and date of birth in Profile to unlock TDEE & macro targets
            </span>
            <ChevronRightIcon className="size-4 shrink-0" />
          </Link>
        ) : null}
      </section>

      {/* Wellness Row (Sleep / Steps / Stress) */}
      <section aria-label="Daily wellness cards" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          className={cn(
            "flex min-h-24 flex-col justify-between gap-3 rounded-3xl bg-card p-4 text-left shadow-xs ring-1 ring-border/60 transition-colors hover:bg-muted/40",
            PRESSABLE,
          )}
          onClick={() => setCheckInOpen(true)}
          type="button"
        >
          <MoonIcon className="size-6 text-violet-600 dark:text-violet-400" />
          <div>
            <p className="font-display-sn text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {overview.wellness.sleep_hours !== null
                ? `${overview.wellness.sleep_hours} h`
                : "Log"}
            </p>
            <p className="text-xs text-muted-foreground">
              {overview.wellness.sleep_quality
                ? `Sleep · ${SLEEP_LABEL[overview.wellness.sleep_quality] ?? ""}`
                : "Sleep duration & quality"}
            </p>
          </div>
        </button>

        <div className="flex min-h-24 flex-col justify-between gap-3 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-border/60">
          <FootprintsIcon className="size-6 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="font-display-sn text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {overview.wellness.steps.toLocaleString()}
              <span className="ml-1 text-xs font-medium text-muted-foreground">
                / {overview.wellness.step_goal.toLocaleString()}
              </span>
            </p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-emerald-500/15">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (overview.wellness.steps / Math.max(1, overview.wellness.step_goal)) * 100,
                    ),
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>

        <button
          className={cn(
            "flex min-h-24 flex-col justify-between gap-3 rounded-3xl bg-card p-4 text-left shadow-xs ring-1 ring-border/60 transition-colors hover:bg-muted/40",
            PRESSABLE,
          )}
          onClick={() => setCheckInOpen(true)}
          type="button"
        >
          <SparklesIcon className="size-6 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-display-sn text-2xl font-bold tracking-tight text-foreground">
              {overview.wellness.stress_level
                ? STRESS_LABEL[overview.wellness.stress_level]
                : "Check in"}
            </p>
            <p className="text-xs text-muted-foreground">Daily stress level</p>
          </div>
        </button>
      </section>

      {/* Macros Grid */}
      <section aria-labelledby="macro-goals-heading" className="space-y-3">
        <h2 className="font-display-sn text-xl font-bold tracking-tight" id="macro-goals-heading">
          Macronutrients
        </h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {MACROS.map((macro) => {
            const eaten = Math.round(overview.totals[macro.field]);
            const goal = overview.metabolic.goals?.[macro.key] ?? null;
            const pct = goal && goal > 0 ? Math.round((eaten / goal) * 100) : null;
            return (
              <li
                className="flex flex-col justify-between gap-4 rounded-3xl bg-card p-4 shadow-xs ring-1 ring-border/60"
                key={macro.key}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-muted-foreground">{macro.label}</span>
                  {pct !== null ? (
                    <ProgressRing
                      indicatorClassName={macro.ring}
                      size={48}
                      strokeWidth={5}
                      value={eaten / Math.max(1, goal ?? 1)}
                    >
                      <span className="font-mono text-[10px] font-semibold tabular-nums">
                        {pct}%
                      </span>
                    </ProgressRing>
                  ) : (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        macro.tile,
                      )}
                    >
                      g
                    </span>
                  )}
                </div>
                <p className="flex flex-wrap items-baseline gap-x-1">
                  <span className="font-display-sn text-3xl font-bold tracking-tight tabular-nums">
                    {eaten}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {goal ? `/ ${goal} g` : "g"}
                  </span>
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Daily Trackers Row: Hydration + Exercise & Caffeine */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          className={cn(
            "flex flex-col gap-3 rounded-3xl bg-card p-5 text-left shadow-xs ring-1 ring-border/60 transition-colors hover:bg-muted/40",
            PRESSABLE,
          )}
          onClick={() => setWaterOpen(true)}
          type="button"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
              <DropletIcon className="size-5 text-sky-600 dark:text-sky-400" />
              <span>Hydration tracker</span>
            </span>
            <span className="font-mono text-xs text-sky-700 dark:text-sky-300">+ Pour water</span>
          </div>
          <p className="font-display-sn text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
            {overview.wellness.water_ml.toLocaleString()}
            <span className="ml-1.5 text-sm font-medium text-muted-foreground">
              / {overview.wellness.water_goal_ml.toLocaleString()} ml
            </span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-sky-500/15">
            <div
              className="h-full rounded-full bg-sky-500 transition-[width] duration-300"
              style={{
                width: `${Math.min(
                  100,
                  Math.round(
                    (overview.wellness.water_ml / Math.max(1, overview.wellness.water_goal_ml)) *
                      100,
                  ),
                )}%`,
              }}
            />
          </div>
        </button>

        <div className="flex flex-col justify-between gap-3 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/60">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
              <ActivityIcon className="size-5 text-amber-600 dark:text-amber-400" />
              <span>Movement & Caffeine</span>
            </span>
            <Link
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
              href="/fitness/tools"
            >
              <CoffeeIcon className="size-3.5" />
              <span>Caffeine calculator</span>
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-muted/50 px-3.5 py-2.5">
              <span className="block font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Active minutes
              </span>
              <span className="font-display-sn text-xl font-bold tabular-nums">
                {overview.wellness.exercise_minutes} min
              </span>
            </div>
            <div className="rounded-2xl bg-muted/50 px-3.5 py-2.5">
              <span className="block font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Caffeine cap
              </span>
              <span className="font-display-sn text-xl font-bold tabular-nums">
                {overview.wellness.caffeine_mg}
                {overview.metabolic.caffeine_limit
                  ? ` / ${overview.metabolic.caffeine_limit.limit_mg} mg`
                  : " mg"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Logbook Entries List */}
      <section aria-labelledby="day-entries-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display-sn text-xl font-bold tracking-tight" id="day-entries-heading">
            {dayLabel}
          </h2>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {overview.entries.length} {overview.entries.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        {overview.entries.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card/70 p-8 text-center">
            <p className="font-display-sn text-base font-bold text-foreground">
              No logs recorded for {overview.local_date}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Log a meal, scan a photo, track a workout, or log blood glucose/vitals.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                className={PLATE_PRIMARY_BUTTON}
                onClick={() => setEntryDialogOpen(true)}
                type="button"
              >
                + Log entry
              </button>
              <Link className={PLATE_SECONDARY_BUTTON} href="/fitness/meal-plans">
                Open Meal Plans
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid gap-2.5">
            {overview.entries.map((entry) => {
              const syncedIds = Array.isArray(entry.metadata.synced_fact_ids)
                ? entry.metadata.synced_fact_ids
                : [];
              return (
                <li key={entry.entry_id}>
                  <Link
                    className={cn(
                      "flex items-center gap-3.5 rounded-3xl bg-card p-3.5 shadow-xs ring-1 ring-border/60 transition-colors hover:bg-muted/40 sm:p-4",
                      PRESSABLE,
                    )}
                    href={`/fitness/entries/${entry.entry_id}`}
                  >
                    {entry.photo_id ? (
                      <Image
                        alt={entry.title}
                        className="size-12 shrink-0 rounded-2xl object-cover ring-1 ring-border/60"
                        height={48}
                        src={`/api/patient/fitness/photos/${entry.photo_id}`}
                        unoptimized
                        width={48}
                      />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted/60">
                        <EntryIcon type={entry.entry_type} />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-semibold text-foreground">{entry.title}</p>
                        {syncedIds.length > 0 ? (
                          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Synced to History
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {entry.meal_type ? `${entry.meal_type} · ` : ""}
                        {new Date(entry.measured_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {entry.entry_type === "food" &&
                        (entry.protein_grams || entry.carbs_grams || entry.fat_grams)
                          ? ` · P ${Math.round(entry.protein_grams ?? 0)}g · C ${Math.round(
                              entry.carbs_grams ?? 0,
                            )}g · F ${Math.round(entry.fat_grams ?? 0)}g`
                          : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-display-sn text-sm font-bold text-foreground tabular-nums">
                        {entryBadge(entry)}
                      </span>
                      <ChevronRightIcon className="size-4 text-muted-foreground" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <WaterSheet
        localDate={overview.local_date}
        onClose={() => setWaterOpen(false)}
        onLogged={() => load(selectedDate)}
        open={waterOpen}
        wellness={overview.wellness}
      />

      <CheckInSheet
        localDate={overview.local_date}
        onClose={() => setCheckInOpen(false)}
        onSaved={() => load(selectedDate)}
        open={checkInOpen}
        wellness={overview.wellness}
      />

      <EntryDialog
        glucoseUnit={overview.profile.glucose_unit}
        localDate={overview.local_date}
        onClose={() => setEntryDialogOpen(false)}
        onCreated={() => load(selectedDate)}
        open={entryDialogOpen}
      />
    </div>
  );
}

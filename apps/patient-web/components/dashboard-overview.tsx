"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import type { AccountState } from "../lib/account/contracts";
import type { FitnessDayOverview } from "../lib/fitness/contracts";
import type { HistoryItem } from "../lib/history/contracts";
import { TABLE, useDayPart } from "../lib/ui/day-part";
import { MINT_PILL, PAPER, PRESSABLE } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { HealthPlate, type HealthPlateCounts } from "./health-plate";
import { usePatientWorkspace } from "./patient-workspace-provider";
import {
  ActivityIcon,
  ArrowUpIcon,
  CoffeeIcon,
  DropletIcon,
  FileTextIcon,
  FlameIcon,
  FootprintsIcon,
  SparklesIcon,
  TriangleAlertIcon,
  UserIcon,
} from "./plate-icons";
import { PaperGrain } from "./ui/paper-grain";
import { ProgressRing } from "./ui/progress-ring";
import { ActionLink, LoadingState, Panel } from "./ui-primitives";

const setupActions = [
  ["Review personal details", "/profile"],
  ["Add conditions", "/history"],
  ["Add medicines", "/history"],
  ["Add allergies", "/history"],
  ["Add procedures", "/history"],
  ["Add documents", "/documents"],
  ["Start guided intake", "/encounter"],
] as const;

function computeDashboardCounts(historyItems: HistoryItem[], docsCount: number) {
  const activeHistory = historyItems.filter((item) => item.verificationState !== "SUPERSEDED");
  return {
    history: historyItems.length,
    documents: docsCount,
    breakdown: {
      conditions: activeHistory.filter((i) => i.factType === "PROBLEM").length,
      medicines: activeHistory.filter((i) => i.factType === "MEDICATION").length,
      allergies: activeHistory.filter((i) => i.factType === "ALLERGY").length,
      procedures: activeHistory.filter(
        (i) =>
          i.factType === "PROCEDURE" ||
          i.factType === "INVESTIGATION" ||
          i.factType === "OBSERVATION",
      ).length,
      documents: docsCount,
    },
  };
}

export function DashboardOverview() {
  const router = useRouter();
  const workspace = usePatientWorkspace();
  const [fallbackAccount, setFallbackAccount] = useState<AccountState | undefined>();
  const [counts, setCounts] = useState<{
    history: number;
    documents: number;
    breakdown: HealthPlateCounts;
  }>(() => {
    const cachedHistory = workspace?.getCached<HistoryItem[]>("history") ?? [];
    const cachedDocs = workspace?.getCached<unknown[]>("documents");
    return computeDashboardCounts(cachedHistory, cachedDocs ? cachedDocs.length : 0);
  });
  const [remedyQuestion, setRemedyQuestion] = useState("");
  const [setupExpandedOverride, setSetupExpandedOverride] = useState<boolean | null>(null);
  const [fitness, setFitness] = useState<FitnessDayOverview | null>(
    () => workspace?.getCached<FitnessDayOverview>("fitness:overview:today") ?? null,
  );
  const dayPart = useDayPart();
  const account = workspace ? workspace.account : fallbackAccount;
  const hasSavedRecords = counts.history + counts.documents > 0;
  const setupExpanded = setupExpandedOverride ?? !hasSavedRecords;

  useEffect(() => {
    if (!workspace) {
      void fetch("/api/account/me", { cache: "no-store" })
        .then(async (result) => setFallbackAccount((await result.json()) as AccountState))
        .catch(() => setFallbackAccount({ state: "ANONYMOUS" }));
    }

    void Promise.allSettled([
      fetch("/api/patient/history", { cache: "no-store" }).then(async (r) =>
        r.ok ? r.json() : null,
      ),
      fetch("/api/patient/documents", { cache: "no-store" }).then(async (r) =>
        r.ok ? r.json() : null,
      ),
      fetch("/api/patient/fitness/overview", { cache: "no-store" }).then(async (r) =>
        r.ok ? r.json() : null,
      ),
    ]).then(([historyRes, docsRes, fitnessRes]) => {
      const historyItems: HistoryItem[] =
        historyRes.status === "fulfilled" && Array.isArray(historyRes.value?.items)
          ? (historyRes.value.items as HistoryItem[])
          : [];
      const docsItems =
        docsRes.status === "fulfilled" && Array.isArray(docsRes.value?.items)
          ? docsRes.value.items
          : [];
      if (historyRes.status === "fulfilled" && Array.isArray(historyRes.value?.items)) {
        workspace?.setCached("history", historyItems);
      }
      if (docsRes.status === "fulfilled" && Array.isArray(docsRes.value?.items)) {
        workspace?.setCached("documents", docsItems);
      }
      setCounts(computeDashboardCounts(historyItems, docsItems.length));
      if (
        fitnessRes.status === "fulfilled" &&
        fitnessRes.value &&
        typeof fitnessRes.value.local_date === "string" &&
        typeof fitnessRes.value.totals?.calories === "number"
      ) {
        const overview = fitnessRes.value as FitnessDayOverview;
        workspace?.setCached("fitness:overview:today", overview);
        setFitness(overview);
      }
    });
  }, [workspace]);

  if (!account) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8">
        <h1 className="font-display-sn text-3xl font-extrabold tracking-tight">
          Your health record
        </h1>
        <LoadingState label="Opening your private health record." />
      </div>
    );
  }

  if (account.state !== "AUTHENTICATED") {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8">
        <h1 className="font-display-sn text-3xl font-extrabold tracking-tight">
          Your health record
        </h1>
        <Panel>
          <h2>Sign in to view your private record</h2>
          <p>Your health information is available only after you sign in.</p>
          <ActionLink href="/login">Sign in</ActionLink>
        </Panel>
      </div>
    );
  }

  if (!account.profileComplete) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8">
        <h1 className="font-display-sn text-3xl font-extrabold tracking-tight">
          Your health record
        </h1>
        <Panel>
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
            One step left
          </p>
          <h2>Create your base profile</h2>
          <p>Add your name and basic health details before opening your dashboard.</p>
          <ActionLink href="/profile?setup=1">Continue profile setup</ActionLink>
        </Panel>
      </div>
    );
  }

  const table = TABLE[dayPart];
  const hasQuickQuestion = remedyQuestion.trim().length > 0;

  function askGuidance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = remedyQuestion.trim();
    if (!trimmed) {
      router.push("/guidance");
      return;
    }
    router.push(`/guidance?q=${encodeURIComponent(trimmed)}`);
  }

  return (
    <section
      aria-label="Your health record"
      className={cn("relative min-h-full overflow-x-hidden", table.cloth)}
    >
      <PaperGrain />

      <div className="relative mx-auto flex w-full max-w-[72rem] flex-col gap-8 px-4 py-6 sm:px-8 sm:py-10 lg:px-12">
        {/* Plate Hero Asymmetric Grid */}
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12">
          <div className="space-y-6">
            <header className="space-y-3">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/75 px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.1em] text-emerald-800 uppercase ring-1 ring-black/[0.05] dark:bg-white/[0.08] dark:text-emerald-300 dark:ring-white/10">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
                <span>{table.greetingPrefix} &middot; Private health space</span>
              </p>
              <h1 className="font-display-sn text-[2.125rem] leading-[1.04] font-extrabold tracking-[-0.025em] text-balance text-foreground sm:text-[2.75rem] lg:text-[3.35rem]">
                Welcome back, {account.displayName ?? "patient"}.
              </h1>
              <p className="max-w-[34rem] text-[15px] leading-6 text-pretty text-muted-foreground sm:text-[17px] sm:leading-7">
                Keep your medical history, reports, and personal health details organized in one
                place — with symptom guidance and daily care alongside them.
              </p>
            </header>

            {/* Plate Dashboard Inline Composer Pill */}
            <form
              aria-label="Ask about a home remedy"
              className="max-w-[34rem]"
              onSubmit={askGuidance}
            >
              <div className="flex items-center gap-2 rounded-[1.75rem] bg-white p-1.5 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_16px_32px_-16px_rgb(0_0_0/0.22)] ring-1 ring-black/[0.04] transition-shadow duration-200 focus-within:ring-2 focus-within:ring-emerald-600/35 dark:bg-white/[0.08] dark:shadow-none dark:ring-white/10">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  <SparklesIcon className="size-4.5" />
                </span>
                <input
                  aria-label="Ask about a home remedy"
                  className="min-h-10 min-w-0 flex-1 border-0 bg-transparent px-1 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
                  maxLength={500}
                  onChange={(event) => setRemedyQuestion(event.target.value)}
                  placeholder="Ask about a home remedy or wellness habit…"
                  type="text"
                  value={remedyQuestion}
                />
                <button
                  aria-label="Ask home guidance"
                  className={cn(
                    "inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-[scale,background-color,box-shadow] duration-150",
                    PRESSABLE,
                    hasQuickQuestion
                      ? "bg-emerald-600 text-white shadow-[0_6px_16px_-6px_rgb(5_150_105/0.7)] hover:bg-emerald-700 dark:bg-emerald-500 dark:text-emerald-950"
                      : "bg-foreground/[0.07] text-muted-foreground hover:bg-foreground/12 hover:text-foreground",
                  )}
                  type="submit"
                >
                  <ArrowUpIcon className="size-4.5" />
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-2 text-xs">
                <Link
                  className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 font-semibold text-emerald-800 ring-1 ring-black/[0.06] transition-colors hover:bg-emerald-50 dark:bg-white/[0.08] dark:text-emerald-300 dark:ring-white/10"
                  href="/guidance/disease-prediction"
                >
                  <span>Disease prediction by symptoms &rarr;</span>
                </Link>
                <Link
                  className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 font-semibold text-amber-800 ring-1 ring-black/[0.06] transition-colors hover:bg-amber-50 dark:bg-white/[0.08] dark:text-amber-300 dark:ring-white/10"
                  href="/guidance/ayurvedic"
                >
                  <span>Ayurvedic Upchar &rarr;</span>
                </Link>
              </div>
            </form>
          </div>

          {/* Right Column: Sculpted Ceramic Health Plate */}
          <div className="flex items-center justify-center pt-2 pb-6 lg:py-4">
            <HealthPlate
              className="w-[min(100%,18rem)] sm:w-[21rem] lg:w-[23rem]"
              counts={counts.breakdown}
            />
          </div>
        </div>

        {/* Primary Section: Core Medical Record & Care Workspace (2x2 Grid) */}
        <section aria-label="Core medical record tools" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 className="font-display-sn m-0 text-lg font-bold tracking-tight text-foreground">
              Your Medical Record
            </h2>
            <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Primary health workspace
            </span>
          </div>

          <div className="feature-grid grid grid-cols-1 gap-4 md:grid-cols-2">
            <Panel className="bg-card hover:-translate-y-0.5 hover:shadow-md dark:bg-card/95">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                  <ActivityIcon className="size-5" />
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px]", MINT_PILL)}>
                  {counts.history > 0 ? `${counts.history} entries recorded` : "Your record"}
                </span>
              </div>
              <h2>Medical history &amp; Timeline</h2>
              <p>
                Keep track of conditions, medicines, allergies, procedures, and chronological
                events.
              </p>
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                <ActionLink href="/history" variant="secondary">
                  Open history
                </ActionLink>
                <Link
                  className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                  href="/timeline"
                >
                  Open timeline &rarr;
                </Link>
              </div>
            </Panel>

            <Panel className="bg-card hover:-translate-y-0.5 hover:shadow-md dark:bg-card/95">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                  <FileTextIcon className="size-5" />
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px]", MINT_PILL)}>
                  {counts.documents > 0 ? `${counts.documents} files saved` : "Private vault"}
                </span>
              </div>
              <h2>Documents</h2>
              <p>Keep lab reports, scans, and prescriptions organized inside your private vault.</p>
              <div className="mt-auto pt-2">
                <ActionLink href="/documents" variant="secondary">
                  Open documents
                </ActionLink>
              </div>
            </Panel>

            <Panel className="bg-card hover:-translate-y-0.5 hover:shadow-md dark:bg-card/95">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <UserIcon className="size-5" />
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px]", MINT_PILL)}>
                  Your details
                </span>
              </div>
              <h2>Personal profile &amp; Journey</h2>
              <p>Update your personal details or start a guided pre-visit intake summary.</p>
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                <ActionLink href="/profile" variant="secondary">
                  Open profile
                </ActionLink>
                <Link
                  className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                  href="/encounter"
                >
                  Health journey &rarr;
                </Link>
              </div>
            </Panel>

            <Panel className="bg-card hover:-translate-y-0.5 hover:shadow-md dark:bg-card/95">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <SparklesIcon className="size-5" />
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px]", MINT_PILL)}>
                  2-part guidance
                </span>
              </div>
              <h2>Home guidance &amp; Symptom Care</h2>
              <p>
                Explore possible causes using the body map or browse personalized Ayurvedic Upchar
                home care.
              </p>
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <ActionLink href="/guidance/disease-prediction" variant="secondary">
                  Disease prediction
                </ActionLink>
                <ActionLink href="/guidance/ayurvedic" variant="secondary">
                  Ayurvedic Upchar
                </ActionLink>
              </div>
            </Panel>
          </div>
        </section>

        {/* Compact Beginner Quick-Start Strip (auto-collapses once records exist) */}
        <section
          aria-labelledby="health-record-setup-heading"
          className={cn(
            "setup-checklist flex flex-col gap-3 rounded-3xl p-4 ring-1 ring-black/[0.04] sm:p-5 dark:ring-white/10",
            PAPER,
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
                Optional next steps
              </span>
              <h2
                className="font-display-sn m-0 text-base font-bold tracking-tight text-foreground"
                id="health-record-setup-heading"
              >
                Complete your health record
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {setupExpanded ? (
                <p className="setup-checklist-note m-0 text-xs text-muted-foreground">
                  Quick shortcuts for first-time setup — add only what you want.
                </p>
              ) : null}
              {hasSavedRecords ? (
                <button
                  aria-expanded={setupExpanded}
                  className={cn(
                    "rounded-full border border-border bg-background/90 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-emerald-500/40 hover:bg-muted",
                    PRESSABLE,
                  )}
                  onClick={() => setSetupExpandedOverride((prev) => !(prev ?? !hasSavedRecords))}
                  type="button"
                >
                  {setupExpanded ? "Hide shortcuts" : `Show shortcuts (${setupActions.length})`}
                </button>
              ) : null}
            </div>
          </div>
          {setupExpanded ? (
            <ul className="setup-action-list flex flex-wrap gap-2 p-0 list-none">
              {setupActions.map(([label, href]) => (
                <li key={label}>
                  <Link
                    className={cn(
                      "inline-flex items-center rounded-full border border-border/80 bg-background/85 px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-emerald-500/50 hover:bg-emerald-50 dark:bg-white/[0.06] dark:hover:bg-emerald-950/40",
                      PRESSABLE,
                    )}
                    href={href}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {/* Additional Daily Care: Fitness Tracker Snapshot */}
        <section
          aria-labelledby="dashboard-fitness-heading"
          className={cn(
            "grid gap-4 rounded-3xl p-5 ring-1 ring-black/[0.04] sm:p-6 dark:ring-white/10",
            PAPER,
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="m-0 font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
                  Additional Daily Care &middot; Fitness &amp; Nutrition
                </p>
                {fitness ? (
                  <span
                    className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px]", MINT_PILL)}
                  >
                    {Math.round(fitness.totals.calories)} kcal today
                  </span>
                ) : null}
              </div>
              <h2
                className="font-display-sn m-0 text-xl font-bold tracking-tight text-foreground"
                id="dashboard-fitness-heading"
              >
                Today&apos;s energy, meals &amp; wellness
              </h2>
            </div>
            <ActionLink href="/fitness" variant="primary">
              Open Fitness Tracker
            </ActionLink>
          </div>

          {fitness ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-center gap-3.5 rounded-2xl bg-background/85 p-3.5 ring-1 ring-black/[0.05] dark:bg-white/[0.05] dark:ring-white/10">
                <ProgressRing
                  indicatorClassName="stroke-emerald-500"
                  size={52}
                  strokeWidth={5}
                  value={
                    fitness.metabolic.goals?.calories
                      ? fitness.totals.calories / fitness.metabolic.goals.calories
                      : 0
                  }
                >
                  <FlameIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
                </ProgressRing>
                <div className="min-w-0">
                  <span className="block font-mono text-[11px] text-muted-foreground uppercase">
                    Calories
                  </span>
                  <span className="font-display-sn block text-lg font-bold tracking-tight text-foreground tabular-nums">
                    {Math.round(fitness.totals.calories)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      / {fitness.metabolic.goals?.calories ?? "—"} kcal
                    </span>
                  </span>
                  <span className="block font-mono text-[11px] text-muted-foreground tabular-nums">
                    P {Math.round(fitness.totals.protein_grams)}g · C{" "}
                    {Math.round(fitness.totals.carbs_grams)}g · F{" "}
                    {Math.round(fitness.totals.fat_grams)}g
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl bg-background/85 p-3.5 ring-1 ring-black/[0.05] dark:bg-white/[0.05] dark:ring-white/10">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                  <DropletIcon className="size-5" />
                </span>
                <div>
                  <span className="block font-mono text-[11px] text-muted-foreground uppercase">
                    Hydration
                  </span>
                  <span className="font-display-sn block text-lg font-bold tracking-tight text-foreground tabular-nums">
                    {fitness.wellness.water_ml}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      / {fitness.wellness.water_goal_ml} ml
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl bg-background/85 p-3.5 ring-1 ring-black/[0.05] dark:bg-white/[0.05] dark:ring-white/10">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                  <FootprintsIcon className="size-5" />
                </span>
                <div>
                  <span className="block font-mono text-[11px] text-muted-foreground uppercase">
                    Activity &amp; Sleep
                  </span>
                  <span className="font-display-sn block text-lg font-bold tracking-tight text-foreground tabular-nums">
                    {fitness.wellness.exercise_minutes} min
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      · {fitness.wellness.steps} steps
                    </span>
                  </span>
                  <span className="block font-mono text-[11px] text-muted-foreground tabular-nums">
                    Sleep:{" "}
                    {fitness.wellness.sleep_hours !== null
                      ? `${fitness.wellness.sleep_hours} h`
                      : "—"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl bg-background/85 p-3.5 ring-1 ring-black/[0.05] dark:bg-white/[0.05] dark:ring-white/10">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <CoffeeIcon className="size-5" />
                </span>
                <div>
                  <span className="block font-mono text-[11px] text-muted-foreground uppercase">
                    Metabolic &amp; Caffeine
                  </span>
                  <span className="font-display-sn block text-lg font-bold tracking-tight text-foreground tabular-nums">
                    {fitness.metabolic.tdee
                      ? `${fitness.metabolic.tdee} TDEE`
                      : "Configure profile"}
                  </span>
                  <span className="block font-mono text-[11px] text-muted-foreground tabular-nums">
                    Caffeine {fitness.wellness.caffeine_mg} /{" "}
                    {fitness.metabolic.caffeine_limit?.limit_mg ?? 400} mg
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="m-0 text-sm text-muted-foreground">
              Log meals, water, steps, sleep, and daily nutrition targets in your Fitness Tracker.
            </p>
          )}
        </section>

        {/* Bottom Plate Disclaimer */}
        <p className="m-0 flex items-start gap-2 text-[13px] leading-5 text-muted-foreground">
          <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Educational and personal health record keeping only. SwasthyaSetu does not diagnose,
            prescribe, or replace emergency or clinician care.
          </span>
        </p>
      </div>
    </section>
  );
}

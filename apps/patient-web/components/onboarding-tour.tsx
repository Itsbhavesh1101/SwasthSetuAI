"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

import { PRESSABLE } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { ONBOARDING_TOUR_STEPS } from "./onboarding-tour-steps";
import { usePatientWorkspace } from "./patient-workspace-provider";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CompassIcon, XIcon } from "./plate-icons";

export function OnboardingTour() {
  const workspace = usePatientWorkspace();
  const pathname = usePathname() ?? "";
  const [showStepMap, setShowStepMap] = useState(false);

  if (!workspace?.tourVisible || !workspace.activeTourStep) {
    return null;
  }

  const total = ONBOARDING_TOUR_STEPS.length;
  const stepIndex = workspace.tourStepIndex;
  const step = workspace.activeTourStep;
  const nextStep = stepIndex + 1 < total ? ONBOARDING_TOUR_STEPS[stepIndex + 1] : null;
  const isOnStepPage = pathname === step.href;

  return (
    <aside
      aria-label="SwasthyaSetu guided tour"
      aria-live="polite"
      className="guidance-print-hide fixed inset-x-3 bottom-3 z-40 rounded-3xl border-2 border-emerald-500/45 bg-card/98 p-4 shadow-2xl ring-1 ring-black/5 backdrop-blur-md sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[25.5rem] sm:p-5 dark:ring-white/10 print:hidden"
      role="region"
    >
      <div className="space-y-3">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white uppercase">
              <CompassIcon className="size-3" />
              <span>
                Tour {stepIndex + 1} / {total}
              </span>
            </span>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
              {step.navGroup}
            </span>
          </div>
          <button
            aria-label="Close guided tour"
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={() => workspace.closeTour(true)}
            type="button"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        {/* Title + description */}
        <div className="space-y-1.5">
          <h2 className="font-display-sn m-0 text-base leading-snug font-extrabold tracking-tight text-foreground sm:text-lg">
            {step.title}
          </h2>
          <p className="m-0 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
            {step.summary}
          </p>
        </div>

        {/* Key capabilities */}
        <ul className="m-0 grid list-none gap-1.5 rounded-2xl bg-emerald-500/[0.06] p-3 text-xs leading-snug text-foreground dark:bg-emerald-400/[0.08]">
          {step.highlights.map((item) => (
            <li className="flex items-start gap-2" key={item}>
              <span
                aria-hidden="true"
                className="mt-1 size-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        {!isOnStepPage ? (
          <button
            className={cn(
              "inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-600/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200",
              PRESSABLE,
            )}
            onClick={() => workspace.goToTourStep(stepIndex)}
            type="button"
          >
            <span>Open {step.shortLabel} page</span>
            <ArrowRightIcon className="size-3.5" />
          </button>
        ) : null}

        {/* Interactive step selector bar */}
        <div className="space-y-2 border-t border-border/70 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <div aria-label="Tour progress stops" className="flex flex-wrap gap-1" role="group">
              {ONBOARDING_TOUR_STEPS.map((tourStep, idx) => {
                const current = idx === stepIndex;
                const visited = idx < stepIndex;
                return (
                  <button
                    aria-current={current ? "step" : undefined}
                    aria-label={`Jump to step ${idx + 1}: ${tourStep.shortLabel}`}
                    className={cn(
                      "h-2 cursor-pointer rounded-full transition-all",
                      current
                        ? "w-5 bg-emerald-600 dark:bg-emerald-400"
                        : visited
                          ? "w-2 bg-emerald-500/50 hover:bg-emerald-600"
                          : "w-2 bg-border hover:bg-muted-foreground/60",
                    )}
                    key={tourStep.id}
                    onClick={() => workspace.goToTourStep(idx)}
                    title={`${idx + 1}. ${tourStep.shortLabel}`}
                    type="button"
                  />
                );
              })}
            </div>
            <button
              aria-expanded={showStepMap}
              className="cursor-pointer text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
              onClick={() => setShowStepMap((open) => !open)}
              type="button"
            >
              {showStepMap ? "Hide steps" : "All 10 features"}
            </button>
          </div>

          {showStepMap ? (
            <div className="grid max-h-36 grid-cols-2 gap-1 overflow-y-auto rounded-2xl border border-border/70 bg-background/80 p-2">
              {ONBOARDING_TOUR_STEPS.map((tourStep, idx) => (
                <button
                  className={cn(
                    "cursor-pointer truncate rounded-lg px-2 py-1 text-left text-[11px] font-medium transition-colors",
                    idx === stepIndex
                      ? "bg-emerald-600 font-semibold text-white"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                  key={tourStep.id}
                  onClick={() => {
                    workspace.goToTourStep(idx);
                    setShowStepMap(false);
                  }}
                  type="button"
                >
                  {idx + 1}. {tourStep.shortLabel}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Navigation footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
            onClick={() => workspace.closeTour(true)}
            type="button"
          >
            Skip tour
          </button>

          <div className="flex items-center gap-2">
            {stepIndex > 0 ? (
              <button
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted",
                  PRESSABLE,
                )}
                onClick={() => workspace.goToTourStep(stepIndex - 1)}
                type="button"
              >
                <ArrowLeftIcon className="size-3.5" />
                <span>Back</span>
              </button>
            ) : null}

            {nextStep ? (
              <button
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700",
                  PRESSABLE,
                )}
                onClick={() => workspace.goToTourStep(stepIndex + 1)}
                type="button"
              >
                <span>Next: {nextStep.shortLabel}</span>
                <ArrowRightIcon className="size-3.5" />
              </button>
            ) : (
              <button
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700",
                  PRESSABLE,
                )}
                onClick={() => workspace.closeTour(true)}
                type="button"
              >
                <CheckIcon className="size-3.5" strokeWidth={2.5} />
                <span>Finish tour</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

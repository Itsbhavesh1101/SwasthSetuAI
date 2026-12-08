"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { ClinicalContextSnapshot } from "../../lib/symptom-checker/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { DashboardIcon, ShieldAlertIcon, SparklesIcon, StethoscopeIcon } from "../plate-icons";

const GUIDANCE_TABS = [
  { href: "/guidance", label: "Overview", Icon: DashboardIcon, exact: true },
  {
    href: "/guidance/disease-prediction",
    label: "1. Disease prediction",
    Icon: StethoscopeIcon,
    exact: false,
  },
  {
    href: "/guidance/ayurvedic",
    label: "2. Ayurvedic upchar",
    Icon: SparklesIcon,
    exact: false,
  },
] as const;

export function GuidanceSubnav({
  clinicalContext,
}: Readonly<{ clinicalContext?: ClinicalContextSnapshot | null }>) {
  const pathname = usePathname() ?? "";
  const allergies = clinicalContext?.allergies ?? [];
  const conditions = clinicalContext?.conditions ?? [];
  const medications = clinicalContext?.medications ?? [];
  const pregnancyStatus = clinicalContext?.pregnancy_status;

  const hasContext =
    allergies.length > 0 ||
    conditions.length > 0 ||
    medications.length > 0 ||
    Boolean(pregnancyStatus);

  return (
    <div className="space-y-3">
      <div className="guidance-print-hide flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav aria-label="Home guidance sections" className="flex flex-wrap gap-2">
          {GUIDANCE_TABS.map(({ href, label, Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all duration-150",
                  PRESSABLE,
                  active
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                    : "border-border bg-card text-foreground/80 hover:bg-muted",
                )}
                href={href}
                key={href}
              >
                <Icon className="size-3.5" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <Link
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/[0.08] px-3.5 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-500/[0.15] dark:text-rose-300",
            PRESSABLE,
          )}
          href="/urgent-help"
        >
          <ShieldAlertIcon className="size-3.5" />
          <span>Emergency red-flag guide</span>
        </Link>
      </div>

      {hasContext ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 bg-card/75 px-3.5 py-2 text-xs text-muted-foreground">
          <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
            SwasthyaSetu Record Context Applied
          </span>
          {allergies.length > 0 ? (
            <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 font-medium text-rose-700 dark:text-rose-300">
              Allergies noted: {allergies.join(", ")}
            </span>
          ) : null}
          {conditions.length > 0 ? (
            <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-800 dark:text-amber-300">
              Conditions: {conditions.join(", ")}
            </span>
          ) : null}
          {medications.length > 0 ? (
            <span className="rounded-full bg-sky-500/10 px-2.5 py-0.5 font-medium text-sky-800 dark:text-sky-300">
              Medicines tracked: {medications.length}
            </span>
          ) : null}
          {pregnancyStatus ? (
            <span className="rounded-full bg-violet-500/10 px-2.5 py-0.5 font-medium text-violet-800 dark:text-violet-300">
              Pregnancy status noted
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

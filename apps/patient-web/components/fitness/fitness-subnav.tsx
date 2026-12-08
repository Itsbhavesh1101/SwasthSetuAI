"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { ClinicalContextSummary } from "../../lib/fitness/contracts";
import { PRESSABLE } from "../../lib/ui/surfaces";
import { cn } from "../../lib/ui/utils";
import { CameraIcon, FlameIcon, SlidersIcon, SparklesIcon, UtensilsIcon } from "../plate-icons";

const TABS = [
  { href: "/fitness", label: "Daily Logbook", Icon: FlameIcon },
  { href: "/fitness/snap", label: "Scan Meal", Icon: CameraIcon },
  { href: "/fitness/meal-plans", label: "Meal Plans & Groceries", Icon: UtensilsIcon },
  { href: "/fitness/tools", label: "Targets & Caffeine", Icon: SlidersIcon },
] as const;

export function FitnessSubnav({
  clinicalContext,
}: Readonly<{ clinicalContext?: ClinicalContextSummary | null }>) {
  const pathname = usePathname();
  const allergies = clinicalContext?.allergies ?? [];
  const conditions = clinicalContext?.conditions ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Fitness Tracker sections" className="flex flex-wrap gap-2">
          {TABS.map(({ href, label, Icon }) => {
            const active =
              href === "/fitness"
                ? pathname === "/fitness" || pathname.startsWith("/fitness/entries")
                : pathname.startsWith(href);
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
            "inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] px-3.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-500/[0.15] dark:text-emerald-300",
            PRESSABLE,
          )}
          href={`/guidance?q=${encodeURIComponent(
            "Review general daily hydration, nutrition balance, and gentle activity habits for wellbeing.",
          )}`}
        >
          <SparklesIcon className="size-3.5" />
          <span>Ask Home guidance</span>
        </Link>
      </div>

      {allergies.length > 0 || conditions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 bg-card/75 px-3.5 py-2 text-xs text-muted-foreground">
          <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
            SwasthyaSetu Context Active
          </span>
          {allergies.length > 0 ? (
            <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 font-medium text-rose-700 dark:text-rose-300">
              Allergies avoided: {allergies.join(", ")}
            </span>
          ) : null}
          {conditions.length > 0 ? (
            <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-800 dark:text-amber-300">
              Conditions noted: {conditions.join(", ")}
            </span>
          ) : null}
          <Link className="ml-auto font-semibold text-primary underline" href="/history">
            Edit in History
          </Link>
        </div>
      ) : null}
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "../lib/ui/utils";
import { ArrowRightIcon, InfoIcon, TriangleAlertIcon } from "./plate-icons";

type ActionVariant = "primary" | "secondary" | "critical";

export const PLATE_PRIMARY_BUTTON =
  "relative inline-flex min-h-11 items-center justify-center gap-2 overflow-hidden rounded-full border border-white/20 bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-1px_2px_rgba(0,0,0,0.2)] transition-[transform,box-shadow,filter,background-color] duration-150 ease-[cubic-bezier(0.4,0,0.2,1)] before:pointer-events-none before:absolute before:inset-0 before:bg-linear-to-br before:from-white/25 before:via-transparent before:to-transparent hover:-translate-y-px hover:bg-emerald-600 hover:shadow-[0_0_28px_rgba(16,185,129,0.42),inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_2px_rgba(0,0,0,0.2)] active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer touch-manipulation select-none";

export const PLATE_SECONDARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground shadow-xs transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.4,0,0.2,1)] hover:-translate-y-px hover:border-emerald-500/40 hover:bg-emerald-50/70 active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 dark:bg-white/[0.06] dark:hover:bg-white/10 cursor-pointer touch-manipulation select-none";

export const PLATE_CRITICAL_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-transparent bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.4,0,0.2,1)] hover:-translate-y-px hover:bg-rose-700 active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 cursor-pointer touch-manipulation select-none";

const actionClassMap: Record<ActionVariant, string> = {
  primary: PLATE_PRIMARY_BUTTON,
  secondary: PLATE_SECONDARY_BUTTON,
  critical: PLATE_CRITICAL_BUTTON,
};

export function ActionLink({
  children,
  href,
  variant = "primary",
  className,
}: Readonly<{
  children: ReactNode;
  href: string;
  variant?: ActionVariant;
  className?: string;
}>) {
  return (
    <Link
      className={cn(`action-link action-link--${variant}`, actionClassMap[variant], className)}
      href={href}
    >
      <span>{children}</span>
      <ArrowRightIcon className="size-4" />
    </Link>
  );
}

export function PageHeader({
  actions,
  description,
  eyebrow,
  title,
}: Readonly<{ actions?: ReactNode; description?: string; eyebrow?: string; title: string }>) {
  return (
    <header className="page-header flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2">
        {eyebrow ? (
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display-sn text-3xl leading-[1.08] font-extrabold tracking-[-0.025em] text-balance text-foreground sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl text-[15px] leading-relaxed text-pretty text-muted-foreground sm:text-base">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <article
      className={cn(
        "panel flex flex-col gap-3 rounded-3xl bg-card p-5 text-card-foreground shadow-xs ring-1 ring-border/70 transition-[transform,box-shadow] duration-200 sm:p-6 [&_h2]:font-display-sn [&_h2]:text-lg [&_h2]:font-bold [&_h2]:tracking-tight [&_p]:text-[15px] [&_p]:leading-relaxed [&_p]:text-muted-foreground",
        className,
      )}
    >
      {children}
    </article>
  );
}

export function StatusBanner({
  children,
  title,
  tone = "info",
}: Readonly<{ children: ReactNode; title: string; tone?: "info" | "critical" }>) {
  const isCritical = tone === "critical";
  return (
    <section
      aria-labelledby={`status-${tone}-title`}
      className={cn(
        "status-banner flex items-start gap-3.5 rounded-3xl p-4 sm:p-5",
        isCritical
          ? "bg-rose-500/[0.08] text-rose-950 ring-1 ring-rose-500/25 dark:bg-rose-500/[0.12] dark:text-rose-100"
          : "bg-emerald-500/[0.08] text-foreground ring-1 ring-emerald-500/20 dark:bg-emerald-400/[0.1]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-2xl",
          isCritical
            ? "bg-rose-600 text-white"
            : "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950",
        )}
      >
        {isCritical ? (
          <TriangleAlertIcon className="size-4.5" />
        ) : (
          <InfoIcon className="size-4.5" />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <h2
          className="font-display-sn text-base font-bold tracking-tight"
          id={`status-${tone}-title`}
        >
          {title}
        </h2>
        <div className="text-sm leading-relaxed text-muted-foreground [&_p]:m-0">{children}</div>
      </div>
    </section>
  );
}

export function LoadingState({ label }: Readonly<{ label: string }>) {
  return (
    <section
      aria-busy="true"
      aria-live="polite"
      className="state-panel flex flex-row items-center gap-4 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
      role="status"
    >
      <span aria-hidden="true" className="loading-indicator shrink-0" />
      <div className="space-y-0.5">
        <h2 className="font-display-sn text-base font-bold text-foreground">One moment</h2>
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </section>
  );
}

export function ErrorState({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <section
      aria-labelledby="patient-error-title"
      className="state-panel flex flex-row items-start gap-4 rounded-3xl bg-rose-500/[0.06] p-6 ring-1 ring-rose-500/20"
      role="alert"
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-rose-600 text-white"
      >
        <TriangleAlertIcon className="size-5" />
      </span>
      <div className="space-y-3">
        <div className="space-y-1">
          <h2
            className="font-display-sn text-lg font-bold text-foreground"
            id="patient-error-title"
          >
            Something interrupted this page
          </h2>
          <p className="text-sm text-muted-foreground">
            No information was submitted. You can safely try to open the page again.
          </p>
        </div>
        <button
          className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
          onClick={onRetry}
          type="button"
        >
          Try this page again
        </button>
      </div>
    </section>
  );
}

export function UnavailableState({
  availableIn,
  description,
  title,
}: Readonly<{ availableIn: string; description: string; title: string }>) {
  return (
    <section
      aria-labelledby="unavailable-title"
      className="state-panel state-panel--unavailable flex flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
    >
      <div className="space-y-1.5">
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
          Not available yet
        </p>
        <h2 className="font-display-sn text-xl font-bold text-foreground" id="unavailable-title">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
        <p className="text-sm font-semibold text-foreground">Planned for {availableIn}.</p>
      </div>
      <button
        className={cn("button button--disabled", PLATE_SECONDARY_BUTTON, "opacity-50")}
        disabled
        type="button"
      >
        Continue unavailable
      </button>
    </section>
  );
}

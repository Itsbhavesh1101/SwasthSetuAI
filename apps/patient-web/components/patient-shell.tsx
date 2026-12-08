"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { DAYLIGHT, useDayPart } from "../lib/ui/day-part";
import { cn } from "../lib/ui/utils";
import { AccountMenu } from "./account-menu";
import { AppearanceToggleTab } from "./appearance-tabs";
import { OnboardingTour } from "./onboarding-tour";
import { PatientNavigation } from "./patient-navigation";
import { PatientWorkspaceProvider, usePatientWorkspace } from "./patient-workspace-provider";
import {
  AppLogo,
  AppLogoIcon,
  CompassIcon,
  SproutMenuGlyph,
  TuckSidebarGlyph,
} from "./plate-icons";
import { PaperGrain } from "./ui/paper-grain";
import { UrgentHelpLink } from "./urgent-help-link";

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/profile": "Personal details",
  "/fitness": "Fitness Tracker",
  "/fitness/snap": "Snap-to-Track · Fitness Tracker",
  "/fitness/meal-plans": "Meal Plans & Groceries · Fitness Tracker",
  "/fitness/tools": "Targets & Caffeine · Fitness Tracker",
  "/history": "Medical history",
  "/timeline": "Medical timeline",
  "/documents": "Health documents",
  "/encounter": "Health journey",
  "/guidance": "Home guidance",
  "/guidance/disease-prediction": "Disease prediction · Home guidance",
  "/guidance/ayurvedic": "Ayurvedic upchar · Home guidance",
  "/urgent-help": "Urgent help",
  "/consent": "Session consent",
  "/language": "Preferred language",
  "/start": "Begin privately",
  "/offline": "Offline",
  "/results": "Results",
};

function resolveBreadcrumbTitle(pathname: string): string {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname];
  if (pathname.startsWith("/fitness")) return "Fitness Tracker";
  if (pathname.startsWith("/guidance")) return "Home guidance";
  if (pathname.startsWith("/intake")) return "Guided intake";
  if (pathname.startsWith("/results")) return "Result preview";
  return "Patient space";
}

export function PatientShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  return (
    <PatientWorkspaceProvider pathname={pathname}>
      <PatientShellFrame pathname={pathname}>{children}</PatientShellFrame>
    </PatientWorkspaceProvider>
  );
}

function TourTriggerButton() {
  const workspace = usePatientWorkspace();
  if (workspace?.account?.state !== "AUTHENTICATED" || !workspace.account.profileComplete) {
    return null;
  }
  return (
    <button
      aria-label="Start interactive website tour"
      aria-pressed={workspace.tourVisible}
      className={cn(
        "guidance-print-hide inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors print:hidden",
        workspace.tourVisible
          ? "border-emerald-600 bg-emerald-600 text-white"
          : "border-border bg-card text-foreground hover:border-emerald-500/40 hover:bg-emerald-50/70 dark:bg-white/[0.06] dark:hover:bg-white/10",
      )}
      onClick={() => workspace.startTour(0)}
      title="Take an interactive tour of SwasthyaSetu"
      type="button"
    >
      <CompassIcon className="size-3.5" />
      <span className="hidden sm:inline">Site tour</span>
    </button>
  );
}

function PatientShellFrame({
  children,
  pathname,
}: Readonly<{ children: ReactNode; pathname: string }>) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dayPart = useDayPart();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (typeof event.key !== "string") return;
      if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setCollapsed((current) => !current);
      }
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const isAuthenticationRoute =
    pathname === "/" || pathname === "/login" || pathname === "/register";
  const isDashboard = pathname === "/dashboard";

  if (isAuthenticationRoute) {
    return (
      <div className="auth-shell relative isolate flex min-h-dvh flex-col overflow-x-clip bg-background md:justify-center">
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-radial-[at_22%_-10%] to-transparent to-70%",
            DAYLIGHT[dayPart],
          )}
        />
        <PaperGrain className="-z-10" />
        <main
          className="auth-main mx-auto flex w-full max-w-[27rem] flex-1 flex-col px-6 pt-5 pb-6 md:min-h-[40rem] md:flex-none md:py-10"
          id="main-content"
          tabIndex={-1}
        >
          <header className="flex h-11 items-center justify-between gap-4">
            <Link
              aria-label="SwasthyaSetu patient home"
              className="auth-brand inline-flex items-center gap-2.5 rounded-full py-1 pr-2 text-foreground no-underline focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
              href="/"
            >
              <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
                <AppLogoIcon className="size-5" />
              </span>
              <span className="font-display-sn text-base font-bold tracking-tight">
                SwasthyaSetu
              </span>
            </Link>
            <UrgentHelpLink />
          </header>

          <div className="mt-8 flex flex-1 flex-col">{children}</div>

          <footer className="mt-auto pt-8 text-center text-xs text-muted-foreground">
            <p className="m-0">
              Private personal health record &middot; Educational wellness project, not medical
              advice.
            </p>
          </footer>
        </main>
      </div>
    );
  }

  const pageTitle = resolveBreadcrumbTitle(pathname);

  return (
    <div className="patient-shell-root flex min-h-svh w-full bg-sidebar text-sidebar-foreground">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      {/* Desktop Inset Sidebar */}
      <aside
        aria-label="Patient workspace"
        className={cn(
          "patient-sidebar sticky top-0 hidden h-svh shrink-0 flex-col justify-between bg-sidebar py-3 transition-[width] duration-200 ease-linear md:flex",
          collapsed ? "w-[4rem]" : "w-64",
        )}
      >
        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-2 px-3">
            {collapsed ? (
              <button
                aria-label="Open sidebar"
                className="mx-auto flex size-10 cursor-pointer items-center justify-center rounded-xl transition-transform hover:scale-105"
                onClick={() => setCollapsed(false)}
                title="Expand sidebar (Ctrl+B)"
                type="button"
              >
                <AppLogo showText={false} />
              </button>
            ) : (
              <>
                <Link
                  aria-label="SwasthyaSetu patient dashboard"
                  className="flex min-w-0 flex-1 items-center rounded-lg px-1 py-1 no-underline"
                  href="/dashboard"
                >
                  <AppLogo showText />
                </Link>
                <button
                  aria-expanded={!collapsed}
                  aria-label="Collapse sidebar"
                  className="group/glyph flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground/75 transition-all hover:bg-white hover:text-foreground hover:shadow-xs hover:ring-1 hover:ring-black/5 dark:hover:bg-white/10 dark:hover:ring-white/10"
                  onClick={() => setCollapsed(true)}
                  title="Toggle sidebar (Ctrl+B)"
                  type="button"
                >
                  <TuckSidebarGlyph />
                </button>
              </>
            )}
          </div>

          <div className={cn("px-4 pt-1", collapsed && "px-2 text-center")}>
            <p className="m-0 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
              />
              <span className={cn(collapsed && "sr-only")}>Private health space</span>
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto py-1">
            <PatientNavigation collapsed={collapsed} />
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-3 px-3 pt-2">
          <AppearanceToggleTab compact={collapsed} />
          {!collapsed ? (
            <div className="rounded-2xl bg-background/70 p-3 text-xs ring-1 ring-border/70 dark:bg-white/[0.04]">
              <p className="m-0 font-semibold text-foreground">Your records, your control</p>
              <p className="mt-0.5 mb-0 leading-snug text-muted-foreground">
                Health information stays within your private account.
              </p>
            </div>
          ) : null}
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            aria-label="Close navigation drawer"
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            type="button"
          />
          <div
            aria-label="Mobile navigation"
            className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col justify-between bg-sidebar p-4 shadow-xl"
            role="dialog"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Link
                  className="flex items-center gap-2 no-underline"
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                >
                  <AppLogo showText />
                </Link>
                <button
                  aria-label="Close navigation"
                  className="flex size-9 items-center justify-center rounded-full bg-muted text-foreground"
                  onClick={() => setMobileOpen(false)}
                  type="button"
                >
                  <TuckSidebarGlyph />
                </button>
              </div>
              <PatientNavigation onNavigate={() => setMobileOpen(false)} />
            </div>
            <div className="space-y-3 border-t border-sidebar-border pt-3">
              <AppearanceToggleTab />
              <UrgentHelpLink className="w-full" />
            </div>
          </div>
        </div>
      ) : null}

      {/* Plate SidebarInset Workspace */}
      <div className="patient-workspace-inset relative flex min-h-svh min-w-0 flex-1 flex-col overflow-x-clip bg-background md:m-2 md:ml-0 md:min-h-[calc(100svh-1rem)] md:rounded-2xl md:shadow-xs md:ring-1 md:ring-border/60">
        <header className="site-header sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border/60 bg-background/85 px-3 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              aria-expanded={mobileOpen}
              aria-label="Open navigation menu"
              className="group/glyph flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-muted md:hidden"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <SproutMenuGlyph />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden font-medium text-muted-foreground sm:inline">
                Personal workspace
              </span>
              <span aria-hidden="true" className="hidden text-muted-foreground/50 sm:inline">
                /
              </span>
              <span className="truncate font-semibold text-foreground">{pageTitle}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <TourTriggerButton />
            <UrgentHelpLink />
            <AccountMenu />
          </div>
        </header>

        <main
          className={cn(
            "main-content relative flex-1",
            !isDashboard && "mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-8",
          )}
          id="main-content"
          tabIndex={-1}
        >
          <div className="plate-page-enter" key={pathname}>
            {children}
          </div>
        </main>

        <footer className="site-footer border-t border-border/60 bg-card/50 px-4 py-4 text-xs text-muted-foreground sm:px-8">
          <div className="mx-auto flex max-w-5xl flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <p className="m-0 font-semibold text-foreground">
              SwasthyaSetu Patient &middot;{" "}
              <span className="font-normal text-muted-foreground">
                Personal health history, documents, and guided wellness guidance.
              </span>
            </p>
            <p className="m-0 text-muted-foreground">
              College project for personal record keeping &mdash; not a medical diagnosis or
              emergency care.
            </p>
          </div>
        </footer>
        <OnboardingTour />
      </div>
    </div>
  );
}

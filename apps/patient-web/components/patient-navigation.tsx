"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { MINT_PILL } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { usePatientWorkspace } from "./patient-workspace-provider";
import {
  ActivityIcon,
  ClockIcon,
  DashboardIcon,
  FileTextIcon,
  FlameIcon,
  HeartPulseIcon,
  JourneyIcon,
  SparklesIcon,
  StethoscopeIcon,
  UserIcon,
} from "./plate-icons";

const NAV_SECTIONS = [
  {
    id: "overview",
    heading: null,
    items: [{ href: "/dashboard", Icon: DashboardIcon, label: "Dashboard" }],
  },
  {
    id: "records",
    heading: "Medical Records",
    items: [
      { href: "/history", Icon: ActivityIcon, label: "History" },
      { href: "/documents", Icon: FileTextIcon, label: "Documents" },
      { href: "/encounter", Icon: JourneyIcon, label: "Health journey" },
      { href: "/timeline", Icon: ClockIcon, label: "Timeline" },
    ],
  },
  {
    id: "daily-care",
    heading: "Daily Care",
    items: [
      { href: "/guidance", Icon: SparklesIcon, label: "Home guidance" },
      { href: "/fitness", Icon: FlameIcon, label: "Fitness Tracker" },
    ],
  },
  {
    id: "account",
    heading: "Account",
    items: [{ href: "/profile", Icon: UserIcon, label: "Profile" }],
  },
] as const;

const GUIDANCE_SUBLINKS = [
  {
    href: "/guidance/disease-prediction",
    index: "1",
    label: "Disease prediction",
    Icon: StethoscopeIcon,
  },
  {
    href: "/guidance/ayurvedic",
    index: "2",
    label: "Ayurvedic upchar",
    Icon: HeartPulseIcon,
  },
] as const;

export function PatientNavigation({
  collapsed = false,
  onNavigate,
}: Readonly<{ collapsed?: boolean; onNavigate?: () => void }>) {
  const pathname = usePathname();
  const workspace = usePatientWorkspace();
  const activeTourHref = workspace?.activeTourHref ?? null;
  const [guidanceExpanded, setGuidanceExpanded] = useState(true);

  return (
    <nav aria-label="Patient navigation" className="patient-navigation grid gap-3 px-2">
      {NAV_SECTIONS.map(({ id, heading, items }, sectionIndex) => (
        <div className="grid gap-1" key={id}>
          {sectionIndex > 0 && collapsed ? (
            <div aria-hidden="true" className="mx-2 my-0.5 h-px bg-border/60" />
          ) : null}
          {sectionIndex > 0 && !collapsed && heading ? (
            <p className="m-0 px-3 pt-1 pb-0.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-muted-foreground/80 uppercase">
              {heading}
            </p>
          ) : null}

          {items.map(({ href, Icon, label }) => {
            const isGuidanceItem = href === "/guidance";
            const isTourTarget = activeTourHref === href;
            const isActive = isGuidanceItem
              ? pathname === "/guidance" || pathname.startsWith("/guidance/")
              : pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));

            if (isGuidanceItem) {
              const guidanceSectionActive =
                isTourTarget ||
                activeTourHref === "/guidance/disease-prediction" ||
                activeTourHref === "/guidance/ayurvedic";
              return (
                <div className="space-y-1" key={href}>
                  <div className="flex items-center gap-1">
                    <Link
                      aria-current={pathname === "/guidance" ? "page" : undefined}
                      aria-label={collapsed ? label : undefined}
                      className={cn(
                        "group flex min-h-11 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-[background-color,color,box-shadow] duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 md:min-h-9 md:gap-2.5 md:px-2.5",
                        collapsed && "justify-center px-0 md:px-0",
                        isActive
                          ? "bg-emerald-500/[0.12] font-semibold text-emerald-800 dark:bg-emerald-400/[0.15] dark:text-emerald-200"
                          : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        isTourTarget &&
                          "ring-2 ring-emerald-500 ring-offset-2 ring-offset-sidebar shadow-[0_0_0_4px_rgba(16,185,129,0.16)]",
                      )}
                      data-tour-spotlight={isTourTarget ? "true" : undefined}
                      href={href}
                      title={collapsed ? label : undefined}
                      {...(onNavigate ? { onClick: () => onNavigate() } : {})}
                    >
                      <Icon
                        className={cn(
                          "size-4.5 shrink-0 transition-colors md:size-4",
                          isActive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-muted-foreground group-hover:text-foreground",
                        )}
                      />
                      {collapsed ? (
                        <span className="sr-only">{label}</span>
                      ) : (
                        <span className="truncate">{label}</span>
                      )}
                    </Link>

                    {!collapsed ? (
                      <button
                        aria-controls="home-guidance-sublinks"
                        aria-expanded={guidanceExpanded || guidanceSectionActive}
                        aria-label="Toggle Home guidance sections"
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none"
                        onClick={() => setGuidanceExpanded((open) => !open)}
                        type="button"
                      >
                        <svg
                          aria-hidden="true"
                          className={cn(
                            "size-3.5 transition-transform duration-150",
                            guidanceExpanded && "rotate-90",
                          )}
                          fill="none"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          viewBox="0 0 24 24"
                        >
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      </button>
                    ) : null}
                  </div>

                  {!collapsed &&
                  (guidanceExpanded ||
                    activeTourHref === "/guidance/disease-prediction" ||
                    activeTourHref === "/guidance/ayurvedic") ? (
                    <div
                      className="ml-3.5 grid gap-0.5 border-l border-border/80 pl-2.5"
                      id="home-guidance-sublinks"
                    >
                      {GUIDANCE_SUBLINKS.map(
                        ({ href: subHref, index, label: subLabel, Icon: SubIcon }) => {
                          const subActive = pathname.startsWith(subHref);
                          const isSubTourTarget = activeTourHref === subHref;
                          return (
                            <Link
                              aria-current={subActive ? "page" : undefined}
                              className={cn(
                                "group flex min-h-9 items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                                subActive
                                  ? "bg-emerald-600 text-white shadow-xs"
                                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                                isSubTourTarget &&
                                  "ring-2 ring-emerald-500 ring-offset-2 ring-offset-sidebar shadow-[0_0_0_4px_rgba(16,185,129,0.16)]",
                              )}
                              data-tour-spotlight={isSubTourTarget ? "true" : undefined}
                              href={subHref}
                              key={subHref}
                              {...(onNavigate ? { onClick: () => onNavigate() } : {})}
                            >
                              <SubIcon
                                className={cn(
                                  "size-3.5 shrink-0",
                                  subActive
                                    ? "text-white"
                                    : "text-muted-foreground group-hover:text-foreground",
                                )}
                              />
                              <span className="truncate">{subLabel}</span>
                              <span
                                className={cn(
                                  "ml-auto rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold",
                                  subActive ? "bg-white/20 text-white" : MINT_PILL,
                                )}
                              >
                                {index}
                              </span>
                            </Link>
                          );
                        },
                      )}
                    </div>
                  ) : null}
                </div>
              );
            }

            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                aria-label={collapsed ? label : undefined}
                className={cn(
                  "group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-[background-color,color,box-shadow] duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 md:min-h-9 md:gap-2.5 md:px-2.5",
                  collapsed && "justify-center px-0 md:px-0",
                  isActive
                    ? "bg-emerald-500/[0.12] font-semibold text-emerald-800 dark:bg-emerald-400/[0.15] dark:text-emerald-200"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  isTourTarget &&
                    "ring-2 ring-emerald-500 ring-offset-2 ring-offset-sidebar shadow-[0_0_0_4px_rgba(16,185,129,0.16)]",
                )}
                data-tour-spotlight={isTourTarget ? "true" : undefined}
                href={href}
                key={href}
                title={collapsed ? label : undefined}
                {...(onNavigate ? { onClick: () => onNavigate() } : {})}
              >
                <Icon
                  className={cn(
                    "size-4.5 shrink-0 transition-colors md:size-4",
                    isActive
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-muted-foreground group-hover:text-foreground",
                  )}
                />
                {collapsed ? (
                  <span className="sr-only">{label}</span>
                ) : (
                  <span className="truncate">{label}</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

"use client";

import { cn } from "../lib/ui/utils";
import { type Appearance, useAppearance } from "./appearance-provider";
import { MonitorIcon, MoonIcon, SunIcon } from "./plate-icons";

const TABS: ReadonlyArray<{ value: Appearance; Icon: typeof SunIcon; label: string }> = [
  { value: "light", Icon: SunIcon, label: "Light" },
  { value: "dark", Icon: MoonIcon, label: "Dark" },
  { value: "system", Icon: MonitorIcon, label: "System" },
];

export function AppearanceToggleTab({
  compact = false,
  className,
}: Readonly<{ compact?: boolean; className?: string }>) {
  const { appearance, setAppearance } = useAppearance();

  if (compact) {
    const next: Appearance =
      appearance === "light" ? "dark" : appearance === "dark" ? "system" : "light";
    const ActiveIcon = TABS.find((tab) => tab.value === appearance)?.Icon ?? SunIcon;
    return (
      <button
        aria-label={`Switch appearance (current: ${appearance})`}
        className="mx-auto flex size-9 cursor-pointer items-center justify-center rounded-lg bg-muted/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        onClick={() => setAppearance(next)}
        title={`Theme: ${appearance}`}
        type="button"
      >
        <ActiveIcon className="size-4" />
      </button>
    );
  }

  return (
    <div
      aria-label="Theme appearance"
      className={cn(
        "grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-800/80",
        className,
      )}
      role="group"
    >
      {TABS.map(({ value, Icon, label }) => {
        const active = appearance === value;
        return (
          <button
            aria-pressed={active}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors",
              active
                ? "bg-background text-foreground shadow-xs dark:bg-neutral-700 dark:text-neutral-100"
                : "text-neutral-500 hover:bg-neutral-200/60 hover:text-foreground dark:text-neutral-400 dark:hover:bg-neutral-700/60",
            )}
            key={value}
            onClick={() => setAppearance(value)}
            type="button"
          >
            <Icon className="size-3.5" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

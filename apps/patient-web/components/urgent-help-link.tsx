import Link from "next/link";

import { cn } from "../lib/ui/utils";

export function UrgentHelpLink({ className }: Readonly<{ className?: string }>) {
  return (
    <Link
      className={cn(
        "urgent-help-link inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-rose-200 bg-rose-50/70 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20",
        className,
      )}
      href="/urgent-help"
    >
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full bg-rose-500 ring-4 ring-rose-500/15"
      />
      <span>Urgent help</span>
    </Link>
  );
}

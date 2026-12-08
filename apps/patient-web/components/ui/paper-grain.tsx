import { cn } from "../../lib/ui/utils";

export function PaperGrain({ className }: Readonly<{ className?: string }>) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <div className="absolute inset-0 opacity-[0.02] [background-image:var(--paper-grain-texture)] dark:opacity-[0.03]" />
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { AccountState } from "../lib/account/contracts";
import { usePatientWorkspace } from "./patient-workspace-provider";
import { LogOutIcon } from "./plate-icons";

function getInitials(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return "P";
  const last = parts[parts.length - 1];
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export function AccountMenu() {
  const router = useRouter();
  const workspace = usePatientWorkspace();
  const [fallbackAccount, setFallbackAccount] = useState<AccountState>({ state: "ANONYMOUS" });

  useEffect(() => {
    if (workspace) return;
    void fetch("/api/account/me", { cache: "no-store" })
      .then(async (r) => setFallbackAccount((await r.json()) as AccountState))
      .catch(() => undefined);
  }, [workspace]);

  const account = workspace?.account ?? fallbackAccount;
  if (account.state !== "AUTHENTICATED") return null;

  const initials = getInitials(account.displayName);

  return (
    <div className="flex items-center gap-2">
      <div className="hidden items-center gap-2 rounded-full bg-muted/70 py-1 pr-3 pl-1 sm:flex">
        <span
          aria-hidden="true"
          className="flex size-7 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
        >
          {initials}
        </span>
        <span className="max-w-36 truncate text-xs font-semibold text-foreground">
          {account.displayName || "Patient"}
        </span>
      </div>
      <button
        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-xs transition-[background-color,border-color,transform] duration-150 hover:border-emerald-500/40 hover:bg-emerald-50/60 active:scale-[0.97] dark:bg-white/[0.06] dark:hover:bg-white/10"
        onClick={async () => {
          const response = await fetch("/api/account/logout", { method: "POST" });
          if (response.ok) {
            workspace?.clearWorkspace();
            router.push("/login");
          }
        }}
        type="button"
      >
        <LogOutIcon className="size-3.5 text-muted-foreground" />
        <span>Sign out{account.displayName ? `, ${account.displayName}` : ""}</span>
      </button>
    </div>
  );
}

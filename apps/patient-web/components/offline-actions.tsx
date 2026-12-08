"use client";

import Link from "next/link";

import { cn } from "../lib/ui/utils";
import { PLATE_PRIMARY_BUTTON, PLATE_SECONDARY_BUTTON } from "./ui-primitives";

export function OfflineActions() {
  return (
    <div className="inline-actions">
      <button
        className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
        onClick={() => window.location.reload()}
        type="button"
      >
        Try again
      </button>
      <Link className={cn("action-link action-link--secondary", PLATE_SECONDARY_BUTTON)} href="/">
        Return home
      </Link>
    </div>
  );
}

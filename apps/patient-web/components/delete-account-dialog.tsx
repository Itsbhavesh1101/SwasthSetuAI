"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { PRESSABLE } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { usePatientWorkspace } from "./patient-workspace-provider";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  TrashIcon,
  TriangleAlertIcon,
  XIcon,
} from "./plate-icons";
import { PLATE_SECONDARY_BUTTON } from "./ui-primitives";

type DeleteStep = "closed" | "confirm" | "password";

export function DeleteAccountSection() {
  const router = useRouter();
  const workspace = usePatientWorkspace();
  const [step, setStep] = useState<DeleteStep>("closed");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const closeModal = useCallback(() => {
    if (busy) return;
    setStep("closed");
    setPassword("");
    setShowPassword(false);
    setError("");
  }, [busy]);

  useEffect(() => {
    if (step === "closed") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeModal();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step, closeModal]);

  function openConfirmation() {
    setPassword("");
    setShowPassword(false);
    setError("");
    setStep("confirm");
  }

  function advanceToPassword() {
    setPassword("");
    setShowPassword(false);
    setError("");
    setStep("password");
  }

  function backToConfirm() {
    if (busy) return;
    setPassword("");
    setShowPassword(false);
    setError("");
    setStep("confirm");
  }

  async function submitPermanentDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const candidate = password;
    if (!candidate.trim()) {
      setError("Enter your current password to continue.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ password: candidate }),
      });

      if (!res.ok) {
        let message = "We could not verify your password or delete your account.";
        try {
          const payload = (await res.json()) as { error?: { message?: string } };
          if (typeof payload?.error?.message === "string" && payload.error.message.trim()) {
            message = payload.error.message;
          }
        } catch {
          // Use fallback message if body cannot be parsed.
        }
        setError(message);
        setPassword("");
        setBusy(false);
        return;
      }

      workspace?.clearWorkspace();
      setPassword("");
      setStep("closed");
      router.push("/login?deleted=1");
    } catch {
      setError("Account deletion could not be completed right now. Please try again.");
      setPassword("");
      setBusy(false);
    }
  }

  const dialog =
    step !== "closed" && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div
              aria-labelledby="delete-account-modal-title"
              aria-modal="true"
              className="plate-rise w-full max-w-lg rounded-3xl border border-rose-500/25 bg-card p-6 shadow-2xl"
              role="dialog"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                    <TriangleAlertIcon className="size-5" />
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-rose-700 uppercase dark:text-rose-300">
                      {step === "confirm"
                        ? "Step 1 of 2 · Confirm deletion"
                        : "Step 2 of 2 · Password verification"}
                    </p>
                    <h2
                      className="mt-1 text-lg font-bold tracking-tight text-foreground"
                      id="delete-account-modal-title"
                    >
                      {step === "confirm"
                        ? "Delete your account permanently?"
                        : "Verify your password"}
                    </h2>
                  </div>
                </div>
                <button
                  aria-label="Close delete account dialog"
                  className={cn(
                    "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50",
                    PRESSABLE,
                  )}
                  disabled={busy}
                  onClick={closeModal}
                  type="button"
                >
                  <XIcon className="size-4" />
                </button>
              </div>

              {step === "confirm" ? (
                <div className="mt-4 space-y-4">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    This permanently deletes your SwasthyaSetu account and erases all stored
                    information. This action cannot be undone.
                  </p>
                  <ul className="space-y-1.5 rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-3.5 text-sm text-foreground/90">
                    <li>• Personal profile, demographics, and contact info</li>
                    <li>• Medical history, medicines, allergies, and timeline</li>
                    <li>• Uploaded documents, meal photos, and fitness logs</li>
                    <li>• Guided intakes, symptom checks, and sign-in credentials</li>
                  </ul>
                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                    <button
                      className={cn(PLATE_SECONDARY_BUTTON, "min-h-10 cursor-pointer")}
                      onClick={closeModal}
                      type="button"
                    >
                      Cancel
                    </button>
                    <button
                      className={cn(
                        "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-rose-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.98]",
                        PRESSABLE,
                      )}
                      onClick={advanceToPassword}
                      type="button"
                    >
                      <span>Continue to verification</span>
                      <ArrowRightIcon className="size-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <form className="mt-4 grid gap-4" noValidate onSubmit={submitPermanentDelete}>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Enter your current password to confirm permanent deletion of your account and
                    all health data.
                  </p>

                  {error ? (
                    <div
                      className="plate-fade rounded-2xl border border-rose-500/30 bg-rose-600/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
                      role="alert"
                    >
                      {error}
                    </div>
                  ) : null}

                  <div className="grid gap-1.5">
                    <label
                      className="pl-1 text-sm font-semibold text-foreground"
                      htmlFor="delete-account-password"
                    >
                      Current password
                    </label>
                    <div className="relative">
                      <input
                        autoComplete="current-password"
                        autoFocus
                        className="h-12 w-full rounded-2xl border border-border bg-background pr-12 pl-4 text-sm text-foreground outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                        disabled={busy}
                        id="delete-account-password"
                        maxLength={128}
                        name="password"
                        onChange={(event) => {
                          setPassword(event.target.value);
                          if (error) setError("");
                        }}
                        placeholder="Enter your password"
                        required
                        type={showPassword ? "text" : "password"}
                        value={password}
                      />
                      <button
                        aria-label={showPassword ? "Mask password" : "Show password"}
                        aria-pressed={showPassword}
                        className="absolute inset-y-0 right-2 my-auto flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                        disabled={busy}
                        onClick={() => setShowPassword((value) => !value)}
                        type="button"
                      >
                        {showPassword ? (
                          <EyeOffIcon className="size-4" />
                        ) : (
                          <EyeIcon className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                    <button
                      className={cn(PLATE_SECONDARY_BUTTON, "min-h-10 cursor-pointer gap-1.5")}
                      disabled={busy}
                      onClick={backToConfirm}
                      type="button"
                    >
                      <ArrowLeftIcon className="size-4" />
                      <span>Back</span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        className={cn(PLATE_SECONDARY_BUTTON, "min-h-10 cursor-pointer")}
                        disabled={busy}
                        onClick={closeModal}
                        type="button"
                      >
                        Cancel
                      </button>
                      <button
                        className={cn(
                          "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-rose-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55",
                          PRESSABLE,
                        )}
                        disabled={busy || !password.trim()}
                        type="submit"
                      >
                        <TrashIcon className="size-4" />
                        <span>{busy ? "Deleting account…" : "Permanently delete account"}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <section
        aria-labelledby="delete-account-heading"
        className="plate-card rounded-3xl border border-rose-500/25 bg-rose-500/[0.04] p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl space-y-1">
            <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-rose-700 uppercase dark:text-rose-300">
              Danger zone
            </p>
            <h3 className="text-base font-bold text-foreground" id="delete-account-heading">
              Delete account
            </h3>
            <p className="text-sm text-muted-foreground">
              Permanently erase your SwasthyaSetu account and all stored personal details, medical
              history, documents, intake journeys, fitness logs, and symptom checks.
            </p>
          </div>
          <button
            className={cn(
              "inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-rose-600/30 bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.98]",
              PRESSABLE,
            )}
            onClick={openConfirmation}
            type="button"
          >
            <TrashIcon className="size-4" />
            <span>Delete account</span>
          </button>
        </div>
      </section>
      {dialog}
    </>
  );
}

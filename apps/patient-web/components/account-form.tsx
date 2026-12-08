"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useSyncExternalStore } from "react";

import { submitAccount } from "../lib/account/client";
import { AUTH_FIELD, PRESSABLE } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { ArrowRightIcon, EyeIcon, EyeOffIcon } from "./plate-icons";

const PASSWORD_MIN = 12;
const subscribeNoop = () => () => {};

function useDeletedNotice(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("deleted") === "1",
    () => false,
  );
}

export function AccountForm({ mode }: Readonly<{ mode: "login" | "register" }>) {
  const router = useRouter();
  const accountDeletedNotice = useDeletedNotice();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordLength, setPasswordLength] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");
    setError("");
    if (!email || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (mode === "register") {
      if (password.length < PASSWORD_MIN) {
        setError("Password must be at least 12 characters long.");
        return;
      }
      if (password !== confirmation) {
        setError("Passwords do not match. Please enter them again.");
        return;
      }
    }
    setBusy(true);
    const result = await submitAccount(mode, {
      email,
      password,
    });
    const passwordInput = form.elements.namedItem("password") as HTMLInputElement;
    passwordInput.value = "";
    setPasswordLength(0);
    const confirmationInput = form.elements.namedItem("confirmation") as HTMLInputElement | null;
    if (confirmationInput) confirmationInput.value = "";
    if (result?.state === "AUTHENTICATED") {
      setSuccess(
        mode === "register" ? "Account created. Let’s create your profile." : "Signed in.",
      );
      router.push(result.profileComplete ? "/dashboard" : "/profile?setup=1");
    } else {
      setError(
        result?.errorMessage ||
          (mode === "login"
            ? "We could not sign you in with those details."
            : "We could not create your account. Check the details and try again."),
      );
      setBusy(false);
    }
  }

  const passwordReady = passwordLength >= PASSWORD_MIN;

  return (
    <form className="account-form mt-7 grid gap-3.5" noValidate onSubmit={submit}>
      {mode === "login" && accountDeletedNotice && !error && !success ? (
        <div
          aria-live="polite"
          className="plate-fade rounded-2xl border border-emerald-500/30 bg-emerald-600/10 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300"
          role="status"
        >
          Your account and all health data have been permanently deleted.
        </div>
      ) : null}
      {error ? (
        <div
          className="plate-fade rounded-2xl bg-rose-600/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
          role="alert"
        >
          {error}
        </div>
      ) : null}
      {success ? (
        <div
          aria-live="polite"
          className="plate-fade rounded-2xl bg-emerald-600/10 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300"
        >
          {success}
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <label className="pl-1 text-sm font-semibold text-muted-foreground" htmlFor="account-email">
          Email address
        </label>
        <input
          autoComplete="email"
          className={AUTH_FIELD}
          id="account-email"
          inputMode="email"
          maxLength={320}
          name="email"
          placeholder="you@example.com"
          required
          type="email"
        />
      </div>

      <div className="grid gap-1.5">
        <label
          className="pl-1 text-sm font-semibold text-muted-foreground"
          htmlFor="account-password"
        >
          Password
        </label>
        <div className="relative">
          <input
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            className={cn(AUTH_FIELD, "pr-14")}
            id="account-password"
            maxLength={128}
            minLength={PASSWORD_MIN}
            name="password"
            onChange={(event) => setPasswordLength(event.target.value.length)}
            placeholder={mode === "register" ? "At least 12 characters" : "Enter your password"}
            required
            type={showPassword ? "text" : "password"}
          />
          <button
            aria-label={showPassword ? "Mask entered characters" : "Reveal entered characters"}
            aria-pressed={showPassword}
            className={cn(
              "absolute inset-y-0 right-2.5 my-auto flex size-10 items-center justify-center rounded-full text-muted-foreground transition-[scale,color] duration-150 ease-out hover:text-foreground active:scale-90",
              PRESSABLE,
            )}
            onClick={() => setShowPassword((value) => !value)}
            type="button"
          >
            {showPassword ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
          </button>
        </div>
        {mode === "register" ? (
          <div className="mt-1 space-y-1.5 px-1">
            <div aria-hidden="true" className="flex gap-1">
              {Array.from({ length: PASSWORD_MIN }, (_, index) => (
                <span
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors duration-150 ease-out",
                    index >= passwordLength
                      ? "bg-foreground/10"
                      : passwordReady
                        ? "bg-emerald-500"
                        : "bg-foreground",
                  )}
                  key={index}
                />
              ))}
            </div>
            <small className="field-hint block text-xs font-medium text-muted-foreground">
              Must be at least 12 characters
            </small>
          </div>
        ) : null}
      </div>

      {mode === "register" ? (
        <div className="grid gap-1.5">
          <label
            className="pl-1 text-sm font-semibold text-muted-foreground"
            htmlFor="account-confirmation"
          >
            Confirm password
          </label>
          <div className="relative">
            <input
              autoComplete="new-password"
              className={cn(AUTH_FIELD, "pr-14")}
              id="account-confirmation"
              maxLength={128}
              minLength={PASSWORD_MIN}
              name="confirmation"
              placeholder="Re-enter your password"
              required
              type={showConfirm ? "text" : "password"}
            />
            <button
              aria-label={
                showConfirm ? "Mask confirmation characters" : "Reveal confirmation characters"
              }
              aria-pressed={showConfirm}
              className={cn(
                "absolute inset-y-0 right-2.5 my-auto flex size-10 items-center justify-center rounded-full text-muted-foreground transition-[scale,color] duration-150 ease-out hover:text-foreground active:scale-90",
                PRESSABLE,
              )}
              onClick={() => setShowConfirm((value) => !value)}
              type="button"
            >
              {showConfirm ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
            </button>
          </div>
        </div>
      ) : null}

      <button
        className={cn(
          "button button--primary font-display-sn mt-2 flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-foreground text-[1.0625rem] font-bold text-background shadow-[0_12px_24px_-12px_rgb(0_0_0/0.45)] transition-[scale,opacity,background-color] duration-150 ease-out hover:opacity-92 active:scale-[0.98] disabled:opacity-60",
          PRESSABLE,
        )}
        disabled={busy}
        type="submit"
      >
        <span>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</span>
        <ArrowRightIcon className="size-5" />
      </button>
    </form>
  );
}

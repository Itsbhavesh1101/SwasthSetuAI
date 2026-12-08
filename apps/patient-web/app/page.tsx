import type { Metadata } from "next";
import Link from "next/link";

import { AccountForm } from "../components/account-form";
import { AUTH_HEADLINE, AUTH_LEAD, AUTH_TEXT_LINK } from "../lib/ui/surfaces";

export const metadata: Metadata = { title: "Sign in" };

export default function PatientHomePage() {
  return (
    <section aria-labelledby="login-title" className="plate-rise flex flex-1 flex-col">
      <header className="space-y-2">
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
          Your private health record
        </p>
        <h1 className={AUTH_HEADLINE} id="login-title">
          Welcome back
        </h1>
        <p className={AUTH_LEAD}>
          Sign in to continue to your medical history, documents, and personal health profile.
        </p>
      </header>
      <AccountForm mode="login" />
      <p className="auth-switch mt-auto pt-8 text-center text-[0.9375rem] text-muted-foreground">
        New to SwasthyaSetu?{" "}
        <Link className={AUTH_TEXT_LINK} href="/register">
          Create account
        </Link>
      </p>
    </section>
  );
}

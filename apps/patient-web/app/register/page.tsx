import Link from "next/link";

import { AccountForm } from "../../components/account-form";
import { AUTH_HEADLINE, AUTH_LEAD, AUTH_TEXT_LINK } from "../../lib/ui/surfaces";

export default function RegisterPage() {
  return (
    <section aria-labelledby="register-title" className="plate-rise flex flex-1 flex-col">
      <header className="space-y-2">
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
          Start your private record
        </p>
        <h1 className={AUTH_HEADLINE} id="register-title">
          Create your patient account
        </h1>
        <p className={AUTH_LEAD}>
          Use your email and a secure password. Your personal details are collected next.
        </p>
      </header>
      <AccountForm mode="register" />
      <p className="auth-switch mt-auto pt-8 text-center text-[0.9375rem] text-muted-foreground">
        Already registered?{" "}
        <Link className={AUTH_TEXT_LINK} href="/login">
          Sign in
        </Link>
      </p>
    </section>
  );
}

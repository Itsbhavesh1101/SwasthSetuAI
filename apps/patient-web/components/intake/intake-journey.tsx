"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { intakeRequest } from "../../lib/intake/client";
import type { IntakeQuestion, IntakeView } from "../../lib/intake/contracts";
import { onboardingRequest } from "../../lib/onboarding/client";
import { cn } from "../../lib/ui/utils";
import { LoadingState, PLATE_PRIMARY_BUTTON, PLATE_SECONDARY_BUTTON } from "../ui-primitives";
import { UrgentHelpLink } from "../urgent-help-link";
import { AnswerControl } from "./answer-control";

const CONTROLLED_RECOVERY_ROUTES = new Map([
  ["SESSION_UNAVAILABLE", "/language"],
  ["CONSENT_REQUIRED", "/consent"],
]);

export function answerBody(question: IntakeQuestion, form: FormData, version: number) {
  const requestedDisposition = String(form.get("response_disposition") ?? "ANSWERED");
  const allowedDisposition =
    requestedDisposition === "UNKNOWN"
      ? question.allow_unknown
      : requestedDisposition === "PREFER_NOT_TO_ANSWER"
        ? question.allow_prefer_not_to_answer
        : requestedDisposition === "SKIPPED"
          ? question.allow_skip || question.requiredness === "OPTIONAL"
          : requestedDisposition === "ANSWERED";
  const responseDisposition = allowedDisposition ? requestedDisposition : "ANSWERED";
  const answered = responseDisposition === "ANSWERED";
  const selected = form.getAll("selected_option_ids").map(String);
  const raw = form.get("value");
  let value: string | boolean | number | null = raw === null ? null : String(raw);
  if (question.answer_type === "BOOLEAN") value = raw === "true";
  if (["NUMBER", "DURATION", "SEVERITY_SCALE"].includes(question.answer_type))
    value = raw === null ? null : Number(raw);
  return {
    question_id: question.question_id,
    question_version: question.question_version,
    answer: {
      schema_version: "intake-answer.v1",
      answer_type: question.answer_type,
      value:
        !answered || ["SINGLE_CHOICE", "MULTI_CHOICE"].includes(question.answer_type)
          ? null
          : value,
      selected_option_ids: answered && selected.length ? selected : null,
      unit: answered && form.get("unit") ? String(form.get("unit")) : null,
      response_disposition: responseDisposition,
      language_code: "en",
      original_text: answered && question.answer_type === "TEXT" ? String(raw ?? "") : null,
    },
    source_type: question.answer_type === "TEXT" ? "PATIENT_TEXT" : "PATIENT_TOUCH",
    expected_version: version,
  };
}

export function IntakeJourney({
  intakeId,
  review = false,
}: {
  intakeId: string;
  review?: boolean;
}) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const [intake, setIntake] = useState<IntakeView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewRequired, setReviewRequired] = useState(false);

  const redirectControlledRecovery = useCallback(
    (code: string) => {
      const route = CONTROLLED_RECOVERY_ROUTES.get(code);
      if (!route) return false;
      setIntake(null);
      setError(null);
      setReviewRequired(false);
      router.replace(route);
      return true;
    },
    [router],
  );

  const load = useCallback(
    async (preserveError = false) => {
      const result = await intakeRequest(`/api/intake/${encodeURIComponent(intakeId)}`);
      if (result.ok) {
        setIntake(result.value);
        if (!preserveError) setError(null);
      } else {
        if (redirectControlledRecovery(result.error.code)) return;
        setError(result.error.message);
      }
    },
    [intakeId, redirectControlledRecovery],
  );

  useEffect(() => {
    let active = true;
    void intakeRequest(`/api/intake/${encodeURIComponent(intakeId)}`).then((result) => {
      if (!active) return;
      if (result.ok) {
        setIntake(result.value);
        setError(null);
      } else {
        if (redirectControlledRecovery(result.error.code)) return;
        setError(result.error.message);
      }
    });
    return () => {
      active = false;
    };
  }, [intakeId, redirectControlledRecovery]);

  useEffect(() => {
    if (intake || error) heading.current?.focus();
  }, [intake, error]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!intake?.current_question || busy) return;
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.name)
      form.set(submitter.name, submitter.value);
    const result = await intakeRequest(`/api/intake/${encodeURIComponent(intakeId)}/answers`, {
      method: "POST",
      body: answerBody(intake.current_question, form, intake.version),
    });
    setBusy(false);
    if (!result.ok) {
      if (redirectControlledRecovery(result.error.code)) return;
      setError(result.error.message);
      if (result.error.code === "RESOURCE_CONFLICT") setReviewRequired(true);
      await load(true);
      return;
    }
    setIntake(result.value);
    setError(null);
    if (result.value.completion_ready) router.push(`/intake/${intakeId}/review`);
  }

  async function complete() {
    if (!intake || busy) return;
    setBusy(true);
    const result = await intakeRequest(`/api/intake/${encodeURIComponent(intakeId)}/complete`, {
      method: "POST",
      body: { expected_version: intake.version },
    });
    setBusy(false);
    if (result.ok) {
      setIntake(result.value);
      setError(null);
    } else {
      if (redirectControlledRecovery(result.error.code)) return;
      setError(result.error.message);
      await load(true);
    }
  }

  async function closeSession() {
    if (busy) return;
    setBusy(true);
    const result = await onboardingRequest<{ state: string }>("/api/onboarding/session/close", {
      method: "POST",
    });
    if (result.ok) router.push("/language");
    else {
      setBusy(false);
      setError("The private session could not be ended. Please try again.");
    }
  }

  if (!intake && !error) return <LoadingState label="Loading your saved intake draft" />;
  if (!intake)
    return (
      <section
        className="state-panel space-y-3 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
        role="alert"
      >
        <div className="space-y-2">
          <h1 className="font-display-sn text-2xl font-bold" ref={heading} tabIndex={-1}>
            Intake unavailable
          </h1>
          <p className="text-sm text-muted-foreground">{error}</p>
          <div className="inline-actions">
            <button
              className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
              onClick={() => void load()}
              type="button"
            >
              Try again
            </button>
            <UrgentHelpLink />
          </div>
        </div>
      </section>
    );

  if (review || intake.status === "COMPLETED") {
    return (
      <div className="page-stack page-stack--narrow plate-rise">
        <header className="page-header space-y-2">
          <p className="eyebrow font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
            Structured intake
          </p>
          <h1
            className="font-display-sn text-3xl font-extrabold tracking-tight text-foreground"
            ref={heading}
            tabIndex={-1}
          >
            {intake.status === "COMPLETED"
              ? "Your intake draft has been saved"
              : "Review your intake draft"}
          </h1>
          <p className="text-[15px] text-muted-foreground">
            This is a patient-provided draft. It is not a diagnosis, treatment plan, urgency
            assessment, or clinician confirmation.
          </p>
          {intake.status === "COMPLETED" ? (
            <div className="pt-2">
              <Link
                className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
                href={`/results/${intakeId}`}
              >
                Open offline synthetic preview
              </Link>
            </div>
          ) : null}
        </header>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <section
          aria-labelledby="patient-information"
          className="content-card space-y-3 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
        >
          <h2 className="font-display-sn text-lg font-bold" id="patient-information">
            Patient-provided information
          </h2>
          {intake.answers.length ? (
            <dl className="review-list">
              {intake.answers.map((answer) => (
                <div key={answer.question_id}>
                  <dt>{answer.question_id.replaceAll(".", " ")}</dt>
                  <dd>
                    {answer.selected_option_ids?.join(", ") ??
                      String(answer.value ?? answer.response_disposition)}{" "}
                    <span className="text-muted-foreground">— {answer.source_label}</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">No answers have been saved.</p>
          )}
        </section>
        <div className="inline-actions">
          {intake.status === "IN_PROGRESS" ? (
            <>
              <Link
                className={cn("action-link action-link--secondary", PLATE_SECONDARY_BUTTON)}
                href={`/intake/${intakeId}`}
              >
                Review or change
              </Link>
              <button
                className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
                disabled={!intake.completion_ready || busy}
                onClick={() => void complete()}
                type="button"
              >
                {busy ? "Saving draft…" : "Complete draft"}
              </button>
            </>
          ) : null}
          <button
            className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
            disabled={busy}
            onClick={() => void closeSession()}
            type="button"
          >
            End private session
          </button>
          <UrgentHelpLink />
        </div>
      </div>
    );
  }

  const question = intake.current_question;
  return (
    <div className="page-stack page-stack--narrow plate-rise">
      <header className="page-header space-y-2">
        <p className="eyebrow font-mono text-[11px] font-medium tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-400">
          Structured intake &middot; {question?.section.replaceAll("_", " ").toLowerCase()}
        </p>
        <h1
          className="font-display-sn text-3xl font-extrabold tracking-tight text-foreground"
          ref={heading}
          tabIndex={-1}
        >
          {question?.prompt ?? "More information is needed"}
        </h1>
        <p className="text-[15px] text-muted-foreground">
          Questions are selected by the saved questionnaire. No percentage or medical conclusion is
          calculated.
        </p>
      </header>
      {error ? (
        <p className="form-error" id="answer-error" role="alert">
          {error}
        </p>
      ) : null}
      {reviewRequired ? (
        <section
          aria-labelledby="conflict-review-heading"
          className="state-panel space-y-3 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70"
        >
          <div className="space-y-2">
            <h2 className="font-display-sn text-lg font-bold" id="conflict-review-heading">
              Review the latest saved draft
            </h2>
            <p className="text-sm text-muted-foreground">
              The saved draft changed before this answer could be accepted. Your unconfirmed answer
              was not submitted again.
            </p>
            <Link
              className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
              href={`/intake/${intakeId}/review`}
            >
              Review latest draft
            </Link>
          </div>
        </section>
      ) : question ? (
        <form
          className="content-card intake-form grid gap-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
          onSubmit={(event) => void submit(event)}
        >
          {question.help_text ? (
            <p className="m-0 text-sm text-muted-foreground" id="question-help">
              {question.help_text}
            </p>
          ) : null}
          {question.answer_type === "TEXT" ? (
            <p className="m-0 rounded-2xl bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
              College demo fixture: enter exactly <code>I report synthetic pain</code>. Other text
              is saved normally and the preview safely abstains.
            </p>
          ) : null}
          <label className="visually-hidden" htmlFor="answer-value">
            {question.prompt}
          </label>
          <AnswerControl
            disabled={busy}
            {...(error ? { errorId: "answer-error" } : {})}
            question={question}
          />
          <div className="inline-actions pt-2">
            <button
              className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
              disabled={busy}
              type="submit"
            >
              {busy ? "Saving…" : "Save and continue"}
            </button>
            {question.allow_unknown ? (
              <button
                className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
                disabled={busy}
                formNoValidate
                name="response_disposition"
                type="submit"
                value="UNKNOWN"
              >
                I do not know
              </button>
            ) : null}
            {question.allow_prefer_not_to_answer ? (
              <button
                className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
                disabled={busy}
                formNoValidate
                name="response_disposition"
                type="submit"
                value="PREFER_NOT_TO_ANSWER"
              >
                Prefer not to answer
              </button>
            ) : null}
            {question.allow_skip || question.requiredness === "OPTIONAL" ? (
              <button
                className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
                disabled={busy}
                formNoValidate
                name="response_disposition"
                type="submit"
                value="SKIPPED"
              >
                Skip this question
              </button>
            ) : null}
            <Link
              className={cn("action-link action-link--secondary", PLATE_SECONDARY_BUTTON)}
              href={`/intake/${intakeId}/review`}
            >
              Review draft
            </Link>
          </div>
        </form>
      ) : (
        <section className="state-panel space-y-2 rounded-3xl bg-card p-6 shadow-xs ring-1 ring-border/70">
          <div className="space-y-2">
            <h2 className="font-display-sn text-lg font-bold">Review is needed</h2>
            <p className="text-sm text-muted-foreground">
              The server has not selected another question.
            </p>
            <Link
              className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
              href={`/intake/${intakeId}/review`}
            >
              Review draft
            </Link>
          </div>
        </section>
      )}
      <div className="inline-actions">
        <button
          className={cn("button button--secondary", PLATE_SECONDARY_BUTTON)}
          disabled={busy}
          onClick={() => void closeSession()}
          type="button"
        >
          End private session
        </button>
        <UrgentHelpLink />
      </div>
    </div>
  );
}

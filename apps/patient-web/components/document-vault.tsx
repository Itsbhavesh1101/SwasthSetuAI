"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

import type { DocumentItem, DocumentState } from "../lib/documents/contracts";
import { MINT_PILL } from "../lib/ui/surfaces";
import { cn } from "../lib/ui/utils";
import { usePatientWorkspace } from "./patient-workspace-provider";
import { DownloadIcon, FileTextIcon, TrashIcon, UploadCloudIcon } from "./plate-icons";
import {
  ErrorState,
  LoadingState,
  Panel,
  PLATE_PRIMARY_BUTTON,
  PLATE_SECONDARY_BUTTON,
} from "./ui-primitives";

export function DocumentVault() {
  const workspace = usePatientWorkspace();
  const [items, setItems] = useState<DocumentItem[] | undefined>(() =>
    workspace?.getCached<DocumentItem[]>("documents"),
  );
  const [anonymous, setAnonymous] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docSearch, setDocSearch] = useState("");
  const listHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    void fetch("/api/patient/documents", { cache: "no-store" })
      .then(async (response) => ({ response, body: (await response.json()) as DocumentState }))
      .then(({ response, body }) => {
        if (!active) return;
        if (response.status === 401 || body.state === "ANONYMOUS") setAnonymous(true);
        else if (!response.ok || body.state !== "AUTHENTICATED") setFailed(true);
        else {
          setItems(body.items);
          workspace?.setCached("documents", body.items);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [revision, workspace]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/patient/documents", {
        method: "POST",
        body: new FormData(form),
      });
      if (!response.ok) {
        setMessage(
          response.status === 413
            ? "That file is larger than 10 MB."
            : "Choose a valid PDF, JPEG, or PNG file.",
        );
        return;
      }
      form.reset();
      setSelectedFile(null);
      setMessage("Document uploaded securely.");
      setRevision((value) => value + 1);
    } catch {
      setMessage("The document could not be uploaded. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (anonymous)
    return (
      <Panel>
        <h2>Sign in to use your document vault</h2>
        <p>Your files are protected by your patient account.</p>
        <Link
          className={cn("action-link action-link--primary", PLATE_PRIMARY_BUTTON, "w-fit")}
          href="/login"
        >
          Sign in <span aria-hidden="true">→</span>
        </Link>
      </Panel>
    );
  if (failed)
    return (
      <ErrorState
        onRetry={() => {
          setFailed(false);
          setRevision((value) => value + 1);
        }}
      />
    );
  if (!items) return <LoadingState label="Opening your private document vault." />;

  return (
    <div className="page-stack plate-rise">
      <form
        className="panel document-upload space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
        onSubmit={upload}
      >
        <div className="flex items-start gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
            <UploadCloudIcon className="size-5" />
          </span>
          <div className="space-y-1">
            <h2 className="font-display-sn text-xl font-bold tracking-tight text-foreground">
              Upload a health document
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              PDF, JPEG, or PNG. Maximum size 10 MB.
            </p>
          </div>
        </div>

        <label className="flex flex-col gap-2 rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-500/[0.03] p-4 text-sm font-semibold text-foreground transition-colors hover:bg-emerald-500/[0.06]">
          <span>Choose document</span>
          <input
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            className="text-sm text-muted-foreground file:mr-4 file:rounded-full file:border-0 file:bg-emerald-600 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-emerald-700"
            name="file"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            required
            type="file"
          />
        </label>

        {selectedFile ? (
          <div className="file-preview-pill inline-flex items-center gap-2 rounded-full bg-muted px-3.5 py-1.5 text-sm">
            <FileTextIcon className="size-4 text-emerald-600" />
            <strong className="font-semibold text-foreground">{selectedFile.name}</strong>
            <small className="font-mono text-xs text-muted-foreground">
              ({Math.ceil(selectedFile.size / 1024)} KB)
            </small>
          </div>
        ) : null}

        {message ? (
          <p
            aria-live="polite"
            className="form-message rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
          >
            {message}
          </p>
        ) : null}

        <div>
          <button
            className={cn("button button--primary", PLATE_PRIMARY_BUTTON)}
            disabled={busy}
            type="submit"
          >
            {busy ? "Uploading…" : "Upload document"}
          </button>
        </div>
      </form>

      <section
        aria-labelledby="document-list-title"
        className="panel space-y-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-border/70 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            className="font-display-sn text-xl font-bold tracking-tight text-foreground focus:outline-none"
            id="document-list-title"
            ref={listHeading}
            tabIndex={-1}
          >
            Your documents
          </h2>
          {items.length > 0 ? (
            <span className={cn("rounded-full px-3 py-1 font-mono text-xs", MINT_PILL)}>
              {items.length} files
            </span>
          ) : null}
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-muted/40 px-6 py-10 text-center ring-1 ring-border/50">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <FileTextIcon className="size-7" />
            </span>
            <p className="m-0 text-sm text-muted-foreground">No documents uploaded yet.</p>
          </div>
        ) : (
          <>
            {items.length > 3 ? (
              <div>
                <input
                  aria-label="Search documents"
                  className="min-h-10 w-full rounded-full border border-input bg-background px-4 text-sm text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-emerald-600 focus-visible:ring-[3px] focus-visible:ring-emerald-600/20"
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Search documents by name…"
                  type="search"
                  value={docSearch}
                />
              </div>
            ) : null}

            <ul className="document-list grid gap-3 p-0 list-none">
              {items
                .filter((item) =>
                  docSearch.trim()
                    ? item.displayName.toLowerCase().includes(docSearch.toLowerCase().trim())
                    : true,
                )
                .map((item) => {
                  const isPdf =
                    item.mimeType === "application/pdf" ||
                    item.displayName.toLowerCase().endsWith(".pdf");
                  return (
                    <li
                      className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-4 ring-1 ring-border/70 transition-colors hover:ring-emerald-500/40 sm:flex-nowrap"
                      key={item.documentId}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                            isPdf
                              ? "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300"
                              : "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
                          )}
                        >
                          <FileTextIcon className="size-5" />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <strong className="block truncate text-sm font-semibold text-foreground sm:text-base">
                            {item.displayName}
                          </strong>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                              {Math.ceil(item.byteSize / 1024)} KB
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 font-mono text-[11px]",
                                MINT_PILL,
                              )}
                            >
                              {isPdf
                                ? "PDF"
                                : item.mimeType.includes("jpeg") || item.mimeType.includes("jpg")
                                  ? "JPEG"
                                  : item.mimeType.includes("png")
                                    ? "PNG"
                                    : "File"}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="inline-actions shrink-0">
                        <a
                          className={cn(
                            "button button--secondary",
                            PLATE_SECONDARY_BUTTON,
                            "min-h-9 px-3.5 py-1.5 text-xs",
                          )}
                          href={`/api/patient/documents/${item.documentId}/content`}
                        >
                          <DownloadIcon className="size-3.5" />
                          <span>Download</span>
                        </a>
                        <button
                          className={cn(
                            "button button--secondary",
                            PLATE_SECONDARY_BUTTON,
                            "min-h-9 px-3.5 py-1.5 text-xs hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300",
                          )}
                          onClick={async () => {
                            if (!window.confirm(`Delete ${item.displayName}?`)) return;
                            const response = await fetch(
                              `/api/patient/documents/${item.documentId}`,
                              {
                                method: "DELETE",
                              },
                            );
                            if (response.ok) {
                              setMessage("Document deleted.");
                              setRevision((value) => value + 1);
                              listHeading.current?.focus();
                            } else setMessage("The document could not be deleted.");
                          }}
                          type="button"
                        >
                          <TrashIcon className="size-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

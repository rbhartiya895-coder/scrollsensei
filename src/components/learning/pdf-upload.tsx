"use client";

import { FileUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useProfile } from "@/components/profile/profile-provider";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { documentLanguages, jobWindowMs, maxPdfBytes, pollIntervalMs, type DocumentJob } from "@/lib/documents/config";

type View =
  | { status: "idle" }
  | { status: "busy"; message: string }
  | { status: "error"; message: string; resumeId?: string }
  | Extract<DocumentJob, { status: "completed" }>;

class JobResponseError extends Error {
  constructor(message: string, readonly retryable: boolean) { super(message); }
}

async function requestJob<T = DocumentJob>(url: string, signal: AbortSignal, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(55_000)]),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new JobResponseError(data?.message ?? "The PDF request could not be confirmed.", response.status >= 500);
  }
  return data;
}

async function loadLatestJob(signal: AbortSignal) {
  const { job } = await requestJob<{ job: DocumentJob | null }>("/api/documents", signal);
  return job;
}

function waitForPoll(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, delay);
    function stop() {
      window.clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", stop, { once: true });
  });
}

function PdfUploadForm({ onDocumentReady, liveEnabled }: {
  onDocumentReady: (documentId: string) => void;
  liveEnabled: boolean;
}) {
  const [view, setView] = useState<View>({ status: "busy", message: "Checking PDF progress…" });
  const active = useRef<AbortController | null>(null);

  const run = useCallback(async (start: (signal: AbortSignal) => Promise<DocumentJob | null>, resumeId = "latest") => {
    if (active.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    let jobId = resumeId;
    let failures = 0;
    let nextDelay = pollIntervalMs;
    const deadline = Date.now() + jobWindowMs + 20_000;
    try {
      const initialJob = await start(signal);
      signal.throwIfAborted();
      if (!initialJob) {
        setView({ status: "idle" });
        return;
      }
      let job: DocumentJob = initialJob;
      if (job.status === "processing") nextDelay = job.retryAfterMs;
      while (job.status === "processing") {
        jobId = job.id;
        if (Date.now() >= deadline) throw new Error("The status check reached its time limit.");
        setView({ status: "busy", message: "Reading your PDF. This may take a few minutes." });
        await waitForPoll(Math.min(nextDelay, deadline - Date.now()), signal);
        try {
          job = await requestJob(`/api/documents/${job.id}`, signal);
          failures = 0;
          nextDelay = job.status === "processing" ? job.retryAfterMs : pollIntervalMs;
        } catch (error) {
          if (signal.aborted || (error instanceof JobResponseError && !error.retryable)) throw error;
          failures += 1;
          if (failures >= 3) throw error;
          nextDelay = pollIntervalMs * failures;
        }
      }
      signal.throwIfAborted();
      if (job.status === "completed") {
        onDocumentReady(job.id);
        setView(job);
      } else setView({ status: "error", message: job.message });
    } catch (error) {
      if (signal.aborted) return;
      const message = error instanceof JobResponseError ? error.message : "The connection was interrupted. Check your connection and try again.";
      const canResume = !(error instanceof JobResponseError) || error.retryable;
      setView({ status: "error", message, resumeId: canResume ? jobId : undefined });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, [onDocumentReady]);

  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => {
      if (!disposed) void run(loadLatestJob);
    });
    return () => {
      disposed = true;
      active.current?.abort();
      active.current = null;
    };
  }, [run]);

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const pdf = form.get("pdf");
    if (!(pdf instanceof File) || !pdf.size || !/\.pdf$/i.test(pdf.name) || (pdf.type && pdf.type !== "application/pdf")) {
      setView({ status: "error", message: "Choose a non-empty PDF file." });
      return;
    }
    if (pdf.size > maxPdfBytes) {
      setView({ status: "error", message: "The PDF must be 4 MiB or smaller." });
      return;
    }
    const query = new URLSearchParams({ language: String(form.get("language")) });
    setView({ status: "busy", message: "Uploading your PDF…" });
    void run((signal) => requestJob(`/api/documents?${query}`, signal, {
      method: "POST",
      headers: {
        "content-type": "application/pdf",
        "x-scrollsensei-filename": encodeURIComponent(Array.from(pdf.name).slice(0, 160).join("")),
      },
      body: pdf,
    }));
  }

  const busy = view.status === "busy";
  const resumeId = view.status === "error" ? view.resumeId : undefined;

  return (
    <div className="upload-body">
      {liveEnabled && <form className="upload-form" onSubmit={upload} aria-busy={busy}>
        <label>
          <span>PDF chapter</span>
          <input name="pdf" type="file" accept="application/pdf,.pdf" required disabled={busy} />
        </label>
        <label>
          <span>Document language</span>
          <select name="language" defaultValue="en-IN" disabled={busy}>
            {Object.entries(documentLanguages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={busy}>Extract text</Button>
      </form>}
      {view.status === "busy" && <p role="status">{view.message}</p>}
      {view.status === "error" && <p role="alert">{view.message}</p>}
      {resumeId && <Button variant="quiet" onClick={() => {
        setView({ status: "busy", message: "Checking PDF progress…" });
        const lookup = resumeId === "latest" ? loadLatestJob :
          (signal: AbortSignal) => requestJob(`/api/documents/${resumeId}`, signal);
        void run(lookup, resumeId);
      }}>Check processing status</Button>}
      {view.status === "completed" && (
        <>
          <p role="status">Text extracted from {view.pages} {view.pages === 1 ? "page" : "pages"}.</p>
          <details className="upload-result">
            <summary>View extracted text</summary>
            <pre>{view.text}</pre>
          </details>
        </>
      )}
    </div>
  );
}

export function PdfUpload({ onDocumentReady, liveEnabled }: {
  onDocumentReady: (documentId: string) => void;
  liveEnabled: boolean;
}) {
  const { state } = useProfile();

  return (
    <Card as="section" className="upload-preview" data-tour="upload" aria-labelledby="upload-title">
      <div className="upload-icon" aria-hidden="true"><FileUp size={27} /></div>
      <div>
        <h2 id="upload-title">Bring your own PDF</h2>
        <p>{liveEnabled ? "Extract text from an English or Hindi PDF chapter, up to 4 MiB and 20 pages." : "New PDF uploads are paused."}</p>
      </div>

      {state.status === "ready" ? (
        <PdfUploadForm onDocumentReady={onDocumentReady} liveEnabled={liveEnabled} />
      ) : liveEnabled && (
        <div className="upload-body">
          <ButtonLink href="/profile" variant="quiet">Set up a profile to upload</ButtonLink>
        </div>
      )}
    </Card>
  );
}

import "server-only";

import { createHash } from "node:crypto";
import { SarvamError } from "../sarvam/client";
import { downloadDocumentMarkdown, getDocumentParseStatus, hasReadableMarkdown, submitDocumentParse } from "../sarvam/document-ai";
import { DocumentArchiveError } from "./archive";
import { documentFailureMessages, pollIntervalMs, type DocumentFailure, type DocumentJob, type DocumentLanguage } from "./config";
import { documentStore, type DocumentRow } from "./store";

export class DocumentRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function publicJob(row: DocumentRow): DocumentJob {
  if (row.status === "completed" && row.extracted_text !== null && row.pages !== null) {
    return { id: row.id, status: "completed", text: row.extracted_text, pages: row.pages };
  }
  if (row.status === "failed") {
    return { id: row.id, status: "failed", message: documentFailureMessages[row.failure ?? "failed"] };
  }
  const nextCheck = Math.min(Date.parse(row.next_poll_at), Date.parse(row.expires_at));
  return { id: row.id, status: "processing", retryAfterMs: Math.max(pollIntervalMs, nextCheck - Date.now()) };
}

export async function getLatestPdfJob(ownerId: string): Promise<DocumentJob | null> {
  const row = await documentStore(ownerId).latest();
  return row ? publicJob(row) : null;
}

function failed(failure: DocumentFailure) {
  return { status: "failed", failure } as const;
}

function submissionFailure(error: unknown): DocumentFailure {
  if (error instanceof SarvamError) {
    if ([400, 413, 415, 422].includes(error.status ?? 0)) return "rejected";
    if (["configuration", "authentication", "quota", "rate_limit"].includes(error.code)) return "unavailable";
  }
  return "uncertain";
}

export async function startPdfJob(ownerId: string, pdf: Uint8Array<ArrayBuffer>, language: DocumentLanguage, originalName: string | null) {
  const store = documentStore(ownerId);
  const reservation = await store.reserve(createHash("sha256").update(pdf).digest("hex"), language);
  if (!reservation.job_id) {
    if (reservation.refusal === "profile_required") throw new DocumentRequestError("Set up a player profile to upload a PDF.", 403);
    if (reservation.refusal === "active_job") throw new DocumentRequestError("Another PDF is still processing.", 409);
    throw new DocumentRequestError("The upload limit has been reached. Try again later.", 429);
  }
  const id = reservation.job_id;
  if (!reservation.is_new) return getPdfJob(ownerId, id);

  let changes: Partial<DocumentRow>;
  try {
    const providerId = await submitDocumentParse(pdf, language, id);
    changes = {
      status: "processing", provider_job_id: providerId,
      next_poll_at: new Date(Date.now() + pollIntervalMs).toISOString(),
    };
  } catch (error) {
    changes = failed(submissionFailure(error));
  }
  const originalSaved = await store.saveOriginal(id, pdf).catch(() => false);
  const updated = await store.update(id, "submitting", {
    ...changes, original_name: originalName, original_saved: originalSaved,
  });
  return updated ? publicJob(updated) : getPdfJob(ownerId, id);
}

async function pollProvider(providerId: string, deadline: AbortSignal): Promise<Partial<DocumentRow>> {
  try {
    const result = await getDocumentParseStatus(providerId, deadline);
    if (result.status === "completed") {
      const text = await downloadDocumentMarkdown(providerId, deadline);
      return hasReadableMarkdown(text)
        ? { status: "completed", pages: result.pages, extracted_text: text }
        : failed("empty");
    }
    if (result.status !== "processing") return failed(result.status);
    return { next_poll_at: new Date(Date.now() + pollIntervalMs).toISOString() };
  } catch (error) {
    if (error instanceof DocumentArchiveError) return failed("invalid_output");
    if (error instanceof SarvamError && ["configuration", "authentication", "quota"].includes(error.code)) {
      // The accepted job can still exist at Sarvam, so retain its reservation.
      return failed("uncertain");
    }
    return { next_poll_at: new Date(Date.now() + 10_000).toISOString() };
  }
}

export async function getPdfJob(ownerId: string, id: string): Promise<DocumentJob> {
  const store = documentStore(ownerId);
  const row = await store.find(id);
  if (!row) throw new DocumentRequestError("PDF job not found.", 404);
  const now = Date.now();
  const expiresAt = Date.parse(row.expires_at);

  let changes: Partial<DocumentRow>;
  let lease: string | undefined;
  if (row.status === "submitting" && now - Date.parse(row.created_at) >= 25_000) {
    changes = failed("uncertain");
  } else if (row.status === "processing" && now >= expiresAt) {
    changes = failed("timed_out");
  } else if (row.status === "processing" && row.provider_job_id && now >= Date.parse(row.next_poll_at)) {
    const claimed = await store.claim(id);
    if (!claimed) return publicJob(row);
    lease = claimed;
    const remainingMs = expiresAt - Date.now();
    changes = remainingMs > 0
      ? await pollProvider(row.provider_job_id, AbortSignal.timeout(Math.min(remainingMs, 30_000)))
      : failed("timed_out");
    if (Date.now() >= expiresAt) changes = failed("timed_out");
  } else {
    return publicJob(row);
  }

  const updated = await store.update(id, row.status, changes, lease) ?? await store.find(id);
  if (!updated) throw new DocumentRequestError("PDF job not found.", 404);
  return publicJob(updated);
}

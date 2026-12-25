import "server-only";

import { z } from "zod";
import { DocumentArchiveError, extractMarkdown, readArchiveBody } from "../documents/archive";
import type { DocumentLanguage } from "../documents/config";
import { getSarvamClient, normalizeSarvamError, SarvamError } from "./client";

const submissionTimeoutMs = 15_000;
const readTimeoutMs = 9_000;
const archiveTimeoutMs = 10_000;
const readOptions = { timeoutInSeconds: 4, maxRetries: 1 };

const jobIdSchema = z.object({ job_id: z.uuid() });
const downloadSchema = z.object({
  method: z.string().transform((value) => value.toUpperCase()).pipe(z.literal("GET")),
  url: z.string().max(8192).pipe(z.url()),
  headers: z.record(z.string(), z.string()).nullish(),
});
const statusName = z.string().transform((value) => value.toLowerCase()).pipe(z.enum([
  "accepted", "pending", "running", "completed", "partially_completed", "failed", "rejected",
]));
const statusSchema = jobIdSchema.extend({
  status: statusName,
  usage: z.object({
    pages_total: z.int().nonnegative().optional(),
    pages_succeeded: z.int().nonnegative().optional(),
    pages_failed: z.int().nonnegative().optional(),
  }).nullish(),
  documents: z.array(z.object({ status: statusName, error: z.unknown().nullish() })).optional(),
});

export async function submitDocumentParse(pdf: Uint8Array<ArrayBuffer>, language: DocumentLanguage, requestId: string) {
  const sdk = getSarvamClient();
  const deadline = AbortSignal.timeout(submissionTimeoutMs);
  let response;
  try {
    response = await sdk.docAi.parse({
      file: [new File([pdf], "chapter.pdf", { type: "application/pdf" })],
      language,
      output_format: "md",
      "Idempotency-Key": requestId,
    }, { abortSignal: deadline, timeoutInSeconds: 15, maxRetries: 0 });
  } catch (error) {
    throw normalizeSarvamError(error, deadline);
  }
  const parsed = jobIdSchema.safeParse(response);
  if (!parsed.success) throw new SarvamError("invalid_response");
  return parsed.data.job_id;
}

export async function getDocumentParseStatus(jobId: string, jobSignal?: AbortSignal) {
  const sdk = getSarvamClient();
  const timeout = AbortSignal.timeout(readTimeoutMs);
  const deadline = jobSignal ? AbortSignal.any([timeout, jobSignal]) : timeout;
  let response;
  try {
    response = await sdk.docAi.getStatus(jobId, {}, { ...readOptions, abortSignal: deadline });
  } catch (error) {
    throw normalizeSarvamError(error, deadline);
  }

  const parsed = statusSchema.safeParse(response);
  if (!parsed.success || parsed.data.job_id !== jobId) throw new SarvamError("invalid_response");
  const { status, usage, documents } = parsed.data;
  if (status === "failed" || status === "rejected") return { status } as const;
  if (status === "partially_completed") return { status: "partial" } as const;
  if (status !== "completed") return { status: "processing" } as const;
  if ((usage?.pages_failed ?? 0) > 0 || documents?.some((doc) => doc.status !== "completed" || doc.error != null)) {
    return { status: "partial" } as const;
  }
  const pages = usage?.pages_succeeded ?? usage?.pages_total;
  if (pages === undefined || pages > 20) throw new SarvamError("invalid_response");
  if (usage?.pages_total !== undefined && pages < usage.pages_total) return { status: "partial" } as const;
  if (pages === 0) return { status: "empty" } as const;
  return { status: "completed", pages } as const;
}

function checkedDownloadUrl(value: string) {
  const url = new URL(value);
  const allowedHost = url.hostname === "saas-prod-akshar-uploads.s3.ap-south-1.amazonaws.com";
  if (!allowedHost || url.protocol !== "https:" || url.port || url.username || url.password || url.hash) {
    throw new DocumentArchiveError("The provider returned an unexpected download location.");
  }
  return url;
}

export async function downloadDocumentMarkdown(jobId: string, jobSignal?: AbortSignal) {
  const sdk = getSarvamClient();
  const readTimeout = AbortSignal.timeout(readTimeoutMs);
  const readDeadline = jobSignal ? AbortSignal.any([readTimeout, jobSignal]) : readTimeout;
  let response;
  try {
    response = await sdk.docAi.getDownloadUrl(jobId, { ...readOptions, abortSignal: readDeadline });
  } catch (error) {
    throw normalizeSarvamError(error, readDeadline);
  }
  const parsed = downloadSchema.safeParse(response);
  if (!parsed.success) throw new DocumentArchiveError("The provider returned invalid download instructions.");
  const url = checkedDownloadUrl(parsed.data.url);
  const headers = new Headers();
  for (const [name, value] of Object.entries(parsed.data.headers ?? {})) {
    if (/^x-amz-(?:checksum-mode|request-payer)$/i.test(name)) headers.set(name, value);
  }

  const timeout = AbortSignal.timeout(archiveTimeoutMs);
  const deadline = jobSignal ? AbortSignal.any([timeout, jobSignal]) : timeout;
  const archive = await fetch(url, { headers, signal: deadline, cache: "no-store", redirect: "error" })
    .catch((error) => { throw normalizeSarvamError(error, deadline); });
  if (!archive.ok) {
    void archive.body?.cancel().catch(() => {});
    throw new SarvamError("unavailable", archive.status);
  }

  let buffer;
  try {
    buffer = await readArchiveBody(archive);
  } catch (error) {
    if (error instanceof DocumentArchiveError) throw error;
    throw normalizeSarvamError(error, deadline);
  }
  return extractMarkdown(buffer, deadline);
}

export function hasReadableMarkdown(text: string) {
  let withoutComments = "";
  let offset = 0;
  for (;;) {
    const start = text.indexOf("<!--", offset);
    if (start < 0) {
      withoutComments += text.slice(offset);
      break;
    }
    withoutComments += text.slice(offset, start);
    const end = text.indexOf("-->", start + 4);
    if (end < 0) break;
    offset = end + 3;
  }
  const visible = withoutComments.replace(/<[^<>]*>|!\[[^\[\]]*\]\([^()]*\)/g, "");
  return /[\p{L}\p{N}]/u.test(visible);
}

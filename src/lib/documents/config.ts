export const documentLanguages = {
  "en-IN": "English",
  "hi-IN": "Hindi",
} as const;

export type DocumentLanguage = keyof typeof documentLanguages;

export function isDocumentLanguage(value: string | null): value is DocumentLanguage {
  return value !== null && Object.hasOwn(documentLanguages, value);
}

export const maxPdfBytes = 4 * 1024 * 1024;
export const maxTextBytes = 512 * 1024;
export const pollIntervalMs = 5_000;
export const jobWindowMs = 5 * 60_000;

export const documentFailureMessages = {
  rejected: "The PDF could not be accepted. Check that it opens and contains at most 20 pages.",
  failed: "The PDF could not be processed. Check the file before trying again.",
  partial: "Some pages could not be read. Check the PDF and try a complete, readable copy.",
  empty: "No readable text was found in the PDF.",
  invalid_output: "The extracted document was invalid or exceeded the text limit.",
  timed_out: "Processing exceeded five minutes. This upload is still protected against duplicate submission.",
  uncertain: "Submission could not be confirmed. The original upload is reserved to prevent duplicate processing.",
  unavailable: "PDF extraction is temporarily unavailable.",
} as const;

export type DocumentFailure = keyof typeof documentFailureMessages;

export type DocumentJob =
  | { id: string; status: "processing"; retryAfterMs: number }
  | { id: string; status: "completed"; text: string; pages: number }
  | { id: string; status: "failed"; message: string };

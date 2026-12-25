import "server-only";

import { maxPdfBytes } from "./config";

export class PdfUploadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function readPdfUpload(request: Request) {
  if (request.headers.get("content-type")?.trim().toLowerCase() !== "application/pdf") {
    throw new PdfUploadError("Choose a PDF file.", 415);
  }
  const announcedSize = request.headers.get("content-length");
  if (announcedSize !== null && Number(announcedSize) > maxPdfBytes) {
    throw new PdfUploadError("The PDF must be 4 MiB or smaller.", 413);
  }
  if (!request.body) throw new PdfUploadError("Choose a non-empty PDF file.", 400);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const timeout = setTimeout(() => void reader.cancel().catch(() => {}), 8_000);
  const deadline = Date.now() + 8_000;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (Date.now() >= deadline) throw new PdfUploadError("The upload timed out.", 408);
      if (done) break;
      size += value.byteLength;
      if (size > maxPdfBytes) throw new PdfUploadError("The PDF must be 4 MiB or smaller.", 413);
      chunks.push(value);
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    if (error instanceof PdfUploadError) throw error;
    throw new PdfUploadError("The upload could not be read.", 400);
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }

  const pdf = Buffer.concat(chunks, size);
  if (!pdf.length) throw new PdfUploadError("Choose a non-empty PDF file.", 400);
  const header = pdf.subarray(0, 12).toString("latin1");
  const trailer = pdf.subarray(-1024).toString("latin1");
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(header) || !/%%EOF[\x00\t\n\f\r ]*$/.test(trailer)) {
    throw new PdfUploadError("The file is not a complete PDF.", 422);
  }
  return pdf;
}

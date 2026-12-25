import "server-only";

import { addAbortSignal } from "node:stream";
import { fromBufferPromise, type Entry } from "yauzl";
import { maxTextBytes } from "./config";

export const maxArchiveBytes = 8 * 1024 * 1024;
const maxExpandedBytes = 24 * 1024 * 1024;
const maxEntries = 128;

export class DocumentArchiveError extends Error {}

export async function readArchiveBody(response: Response) {
  if (!response.body || Number(response.headers.get("content-length")) > maxArchiveBytes) {
    void response.body?.cancel().catch(() => {});
    throw new DocumentArchiveError("The archive exceeded the download limit or had no body.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > maxArchiveBytes) throw new DocumentArchiveError("The archive exceeded the download limit.");
      chunks.push(value);
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function extractMarkdown(buffer: Buffer, signal: AbortSignal) {
  if (buffer.length > maxArchiveBytes) throw new DocumentArchiveError("The archive exceeded the download limit.");
  try {
    const zip = await fromBufferPromise(buffer, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true });
    try {
      signal.throwIfAborted();
      if (zip.entryCount > maxEntries) throw new DocumentArchiveError("The archive had too many entries.");
      let expandedBytes = 0;
      let markdown: Entry | undefined;
      for await (const entry of zip.eachEntry()) {
        signal.throwIfAborted();
        expandedBytes += entry.uncompressedSize;
        if (expandedBytes > maxExpandedBytes || entry.isEncrypted()) {
          throw new DocumentArchiveError("The archive exceeded its limits or contained an encrypted entry.");
        }
        if (!/\.md$/i.test(entry.fileName)) continue;
        if (markdown || entry.uncompressedSize > maxTextBytes) {
          throw new DocumentArchiveError("The archive contained unexpected Markdown files.");
        }
        markdown = entry;
      }
      if (!markdown) throw new DocumentArchiveError("The archive contained no Markdown file.");
      signal.throwIfAborted();
      const stream = addAbortSignal(signal, await zip.openReadStreamPromise(markdown));
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of stream) {
        signal.throwIfAborted();
        bytes += chunk.length;
        if (bytes > maxTextBytes) throw new DocumentArchiveError("The Markdown exceeded the text limit.");
        chunks.push(chunk);
      }
      return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)).replaceAll("\0", "").trim();
    } finally {
      zip.close();
    }
  } catch (error) {
    if (signal.aborted || error instanceof DocumentArchiveError) throw error;
    throw new DocumentArchiveError("The archive was malformed.");
  }
}

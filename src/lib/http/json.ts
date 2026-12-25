import "server-only";

import type { z } from "zod";

export class JsonRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function readJsonInput<T>(request: Request, schema: z.ZodType<T>, maxBodyBytes: number) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new JsonRequestError("Send the lesson request as JSON.", 415);
  }
  if (Number(request.headers.get("content-length")) > maxBodyBytes) throw new JsonRequestError("The lesson request is too large.", 413);
  if (!request.body) throw new JsonRequestError("The lesson request is empty.", 400);

  const reader = request.body.getReader();
  const signal = AbortSignal.timeout(8_000);
  const stop = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (signal.aborted) throw new JsonRequestError("The lesson request timed out.", 408);
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) throw new JsonRequestError("The lesson request is too large.", 413);
      chunks.push(value);
    }
  } catch (error) {
    stop();
    if (error instanceof JsonRequestError) throw error;
    throw new JsonRequestError("The lesson request could not be read.", 400);
  } finally {
    signal.removeEventListener("abort", stop);
    reader.releaseLock();
  }

  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)));
  } catch {
    throw new JsonRequestError("Send a valid JSON lesson request.", 400);
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new JsonRequestError("Check the lesson request and try again.", 422);
  return parsed.data;
}

import "server-only";

import { z } from "zod";
import { SarvamError } from "./client";

export async function sarvamPost<T>(path: string, body: string | FormData, schema: z.ZodType<T>, signal: AbortSignal) {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) throw new SarvamError("configuration");

  let response;
  try {
    response = await fetch(`https://api.sarvam.ai${path}`, {
      method: "POST", cache: "no-store", redirect: "error", body, signal,
      headers: { "api-subscription-key": key, ...(typeof body === "string" ? { "content-type": "application/json" } : {}) },
    });
  } catch {
    throw new SarvamError(signal.aborted ? "timeout" : "unavailable");
  }

  if (!response.ok) {
    const { status } = response;
    await response.body?.cancel().catch(() => {});
    if (status === 401 || status === 403) throw new SarvamError("authentication", status);
    if (status === 402) throw new SarvamError("quota", status);
    if (status === 429) throw new SarvamError("rate_limit", status);
    if (status === 408) throw new SarvamError("timeout", status);
    throw new SarvamError(status >= 500 ? "unavailable" : "request_rejected", status);
  }
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new SarvamError(signal.aborted ? "timeout" : "invalid_response");
  return result.data;
}

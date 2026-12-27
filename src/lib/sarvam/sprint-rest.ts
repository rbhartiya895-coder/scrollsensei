import "server-only";

import { z } from "zod";
import { narrationLanguages } from "../audio/contracts";
import type { LessonLanguage } from "../lessons/languages";
import { SarvamError } from "./client";

export const translationModel = "mayura:v1";
export const recallModel = "saaras:v4";
export const dictateModel = "dictate-v1-2026-11-05";

async function sarvamPost<T>(path: string, body: string | FormData, schema: z.ZodType<T>, signal: AbortSignal) {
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

const translated = z.object({ translated_text: z.string().trim().min(1).max(3_000) });

export async function translateText(text: string, target: LessonLanguage, source: LessonLanguage | "auto", signal: AbortSignal) {
  if (source === target) return text;
  if (!text.trim() || text.length > 1_000) throw new SarvamError("request_rejected");
  const result = await sarvamPost("/translate", JSON.stringify({
    input: text, model: translationModel, mode: "formal",
    source_language_code: source === "auto" ? source : narrationLanguages[source],
    target_language_code: narrationLanguages[target], numerals_format: "international",
  }), translated, signal);
  return result.translated_text;
}

const speechText = z.string().trim().max(3_000);
const recallResponse = z.object({ transcript: speechText });
const dictateResponse = z.object({
  transcript: speechText, text: speechText, degraded: z.string().nullable(), model: z.string().max(64),
});

export function transcribeVoice(kind: "recall", wav: Blob, signal?: AbortSignal, language?: LessonLanguage): Promise<z.infer<typeof recallResponse>>;
export function transcribeVoice(kind: "dictate", wav: Blob, signal?: AbortSignal, language?: LessonLanguage): Promise<z.infer<typeof dictateResponse>>;
export function transcribeVoice(kind: "recall" | "dictate", wav: Blob, signal = AbortSignal.timeout(28_000), language?: LessonLanguage) {
  const form = new FormData();
  form.set("file", wav, "recording.wav");
  form.set("mode", "transcribe");
  if (kind === "recall") {
    form.set("model", recallModel);
    if (language) form.set("language_code", narrationLanguages[language]);
    return sarvamPost("/speech-to-text", form, recallResponse, signal);
  }
  form.set("model", dictateModel);
  form.set("style", JSON.stringify({ preset: "clean" }));
  if (language) form.set("language_code", language === "or" ? "or-IN" : narrationLanguages[language]);
  return sarvamPost("/v2/dictate", form, dictateResponse, signal);
}

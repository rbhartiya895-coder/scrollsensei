import "server-only";

import { setTimeout as delay } from "node:timers/promises";
import type { SarvamAI } from "sarvamai";
import { z } from "zod";
import { narrationLanguages, type NarrationLanguage, type SpeechSegment } from "../audio/contracts";
import { assembleNarration, InvalidAudioError, maxClipBytes, readPcm, sampleRate } from "../audio/wav";
import { getSarvamClient, normalizeSarvamError, SarvamError } from "./client";

export type BulbulModel = "bulbul:v4-flash" | "bulbul:v3";
const defaultModel = "bulbul:v4-flash";
const primarySpeakers: Partial<Record<NarrationLanguage, SarvamAI.TextToSpeechSpeaker>> = {
  en: "aparna_en_edtech", hi: "roopa_hi_narration", bn: "roopa_bn_conversational",
  ta: "gokul_ta_narration", te: "kavitha_te_conversation", gu: "bhavik_gu_conversation",
  kn: "chaitra_kn_conversation", mr: "ishita_mr_conversational", pa: "anand_pa_conversation",
};
const requestChars = 1_200; // Below the REST ceiling of 2,500, including on v3.
const clipSchema = z.object({
  audios: z.tuple([z.string().min(60).max(4 * Math.ceil(maxClipBytes / 3))
    .regex(/^[A-Za-z0-9+/]+={0,2}$/).refine((value) => value.length % 4 === 0)]),
});

export function configuredBulbulModel(): BulbulModel {
  const model = process.env.BULBUL_MODEL?.trim() || defaultModel;
  if (model !== defaultModel && model !== "bulbul:v3") throw new SarvamError("configuration");
  return model;
}

export function planNarration(segments: SpeechSegment[]) {
  if (!segments.length || segments.length > 6 || segments.some(({ text }) => !text.trim() || text.length > 2_400)) {
    throw new InvalidAudioError();
  }
  return segments.flatMap(({ text, language }, segmentIndex) => {
    const sentences = new Intl.Segmenter(language, { granularity: "sentence" }).segment(text);
    const chunks: string[] = [];
    let chunk = "";
    for (const { segment } of sentences) {
      if ((chunk + segment).length > requestChars && chunk) {
        chunks.push(chunk.trim());
        chunk = "";
      }
      for (const { segment: word } of new Intl.Segmenter(language, { granularity: "word" }).segment(segment)) {
        if ((chunk + word).length > requestChars && chunk) {
          chunks.push(chunk.trim());
          chunk = "";
        }
        if (word.length <= requestChars) {
          chunk += word;
        } else {
          // Very long unbroken words still fit the cap without separating combining marks.
          for (const { segment: glyph } of new Intl.Segmenter(language, { granularity: "grapheme" }).segment(word)) {
            if (glyph.length > requestChars) throw new InvalidAudioError();
            if ((chunk + glyph).length > requestChars) {
              chunks.push(chunk);
              chunk = "";
            }
            chunk += glyph;
          }
        }
      }
    }
    if (chunk.trim()) chunks.push(chunk.trim());
    return chunks.map((value) => ({ text: value, language, segmentIndex }));
  });
}

export async function renderNarration(segments: SpeechSegment[], model: BulbulModel, signal = AbortSignal.timeout(85_000)) {
  const plan = planNarration(segments);
  // A translated segment may expand beyond the original text.
  if (plan.length > 24) throw new InvalidAudioError();
  const clips: Buffer[][] = segments.map(() => []);
  const sdk = getSarvamClient();
  const usage = { calls: 0, submittedCharacters: 0 };
  let retryAvailable = true;
  const failTogether = new AbortController();

  try {
    // Run at most two clips at once, retaining their input positions.
    for (let offset = 0; offset < plan.length; offset += 2) {
      const group = plan.slice(offset, offset + 2);
      const rendered = await Promise.all(group.map(async ({ language, text }) => {
        const speaker = model === "bulbul:v3" ? "roopa" : primarySpeakers[language];
        // With no persona override, Bulbul uses its documented default for the target language.
        const attempt = async () => {
          const deadline = AbortSignal.any([signal, failTogether.signal]);
          deadline.throwIfAborted();
          usage.calls++;
          usage.submittedCharacters += Array.from(text).length;
          try {
            return await sdk.textToSpeech.convert({
              language_code: narrationLanguages[language], text, model, speaker,
              speech_sample_rate: sampleRate, output_audio_codec: "wav", enable_preprocessing: true,
            }, { abortSignal: deadline, timeoutInSeconds: 20, maxRetries: 0 });
          } catch (error) {
            throw normalizeSarvamError(error, deadline);
          }
        };

        const response = await attempt().catch(async (error: unknown) => {
          // An explicit rate-limit rejection is safe to retry. Transport failures can be billable.
          if (!(error instanceof SarvamError) || error.code !== "rate_limit" || !retryAvailable) throw error;
          retryAvailable = false;
          await delay(1000, undefined, { signal: AbortSignal.any([signal, failTogether.signal]) });
          return attempt();
        });
        const result = clipSchema.safeParse(response);
        if (!result.success) throw new InvalidAudioError();
        return readPcm(Buffer.from(result.data.audios[0], "base64"));
      }));
      group.forEach(({ segmentIndex }, index) => clips[segmentIndex].push(rendered[index]));
    }
    return { ...assembleNarration(clips), usage };
  } catch (error) {
    failTogether.abort();
    if (signal.aborted) throw new SarvamError("timeout");
    throw error;
  }
}

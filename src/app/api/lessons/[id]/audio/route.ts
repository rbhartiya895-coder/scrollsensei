import { createHash } from "node:crypto";
import { z } from "zod";
import { audioFailureMessages, audioStore, AudioStoreError, type AudioFailure } from "@/lib/audio/store";
import { InvalidAudioError } from "@/lib/audio/wav";
import { liveAiEnabled } from "@/lib/deployment";
import { isSameOriginRequest } from "@/lib/http/origin";
import { lessonStore, LessonStoreError } from "@/lib/lessons/store";
import { extendedLessonStore } from "@/lib/lessons/extended-store";
import { lessonLanguageSchema } from "@/lib/lessons/languages";
import { cachedTranslation, translationKey } from "@/lib/lessons/translation";
import { configuredBulbulModel, renderNarration } from "@/lib/sarvam/bulbul";
import { SarvamError } from "@/lib/sarvam/client";
import { getLearningAccess } from "@/lib/supabase/profiles";

export const maxDuration = 150;
type Context = { params: Promise<{ id: string }> };

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

function generationFailure(error: unknown): AudioFailure {
  if (error instanceof InvalidAudioError) return "invalid_audio";
  if (error instanceof SarvamError && error.code === "timeout") return "timeout";
  if (error instanceof SarvamError && error.code === "rate_limit") return "rate_limited";
  return "unavailable";
}

async function handle(request: Request, context: Context, generate: boolean) {
  const access = await getLearningAccess();
  if (access.status === "onboarding") return json({ message: "Finish setting up your player profile first.", code: "onboarding_required" }, 403);
  if (access.status === "guest") return json({ message: "Sign in to listen to a saved lesson." }, 401);
  if (access.status !== "authenticated") return json({ message: "Narration is temporarily unavailable." }, 503);
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return json({ message: "Lesson not found." }, 404);

  try {
    const storeForLesson = lessonStore(access.userId);
    const target = new URL(request.url).searchParams.get("lang");
    const language = target ? lessonLanguageSchema.safeParse(target) : null;
    if (language && !language.success) return json({ message: "Choose a supported narration language." }, 422);

    let segments;
    if (language?.success) {
      const opened = await storeForLesson.open(id);
      if (!opened) return json({ message: "Lesson not found." }, 404);
      const key = translationKey(opened.lesson, language.data);
      const cached = await extendedLessonStore(access.userId, id).translation(key);
      const translated = cachedTranslation(opened.lesson, cached, language.data);
      if (!translated) return json({ message: "Translate this lesson before generating narration." }, 404);
      segments = translated.narration;
    } else {
      segments = await storeForLesson.narration(id);
      if (!segments) return json({ message: "Lesson not found." }, 404);
    }
    const sourceHash = createHash("sha256").update(JSON.stringify([target || "original", 1, segments])).digest("hex");
    const store = audioStore(access.userId, id, sourceHash);
    if (!generate) return json(await store.read());
    if (!liveAiEnabled()) return json({ message: "New narration generation is paused." }, 503);

    const model = configuredBulbulModel();
    const { audio_id: audioId, is_new: isNew, refusal } = await store.reserve(model);
    if (!audioId) {
      if (refusal === "lesson_unavailable") return json({ message: "Lesson not found." }, 404);
      if (refusal === "active_job") return json({ message: "Narration is busy. Try again shortly." }, 409);
      return json({ message: "The daily narration limit has been reached." }, 429);
    }
    if (!isNew) {
      const existing = await store.read(audioId);
      return json(existing, existing.status === "generating" ? 202 : 200);
    }

    let result;
    try {
      result = await renderNarration(segments, model);
    } catch (error) {
      const failure = generationFailure(error);
      await store.fail(audioId, failure);
      return json({ status: "failed", message: audioFailureMessages[failure] });
    }
    try {
      await store.upload(audioId, result.wav);
    } catch {
      await store.remove(audioId);
      await store.fail(audioId, "storage");
      return json({ status: "failed", message: audioFailureMessages.storage });
    }
    // If PostgREST loses the update response, leave the object intact so an
    // already-committed success remains playable after a status refresh.
    if (!await store.complete(audioId, result.metadata, result.usage)) {
      await store.remove(audioId);
      return json({ status: "failed", message: audioFailureMessages.timeout });
    }
    return json(await store.read(audioId), 201);
  } catch (error) {
    if (error instanceof LessonStoreError || error instanceof AudioStoreError || error instanceof SarvamError) {
      return json({ message: "Narration is temporarily unavailable." }, 503);
    }
    return json({ message: "The narration request could not be completed." }, 500);
  }
}

export function GET(request: Request, context: Context) {
  return handle(request, context, false);
}

export function POST(request: Request, context: Context) {
  if (!isSameOriginRequest(request.headers)) return json({ message: "Open this lesson from ScrollSensei." }, 403);
  return handle(request, context, true);
}

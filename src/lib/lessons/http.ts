import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { DocumentStoreError, documentStore } from "../documents/store";
import { liveAiEnabled } from "../deployment";
import { JsonRequestError, readJsonInput } from "../http/json";
import { isSameOriginRequest } from "../http/origin";
import { getLearningAccess } from "../supabase/profiles";
import { answerRequestSchema, lessonRequestSchema, maxSourceChars, minSourceChars } from "./contracts";
import { generateLearningContent, LessonGenerationError, lessonVersions } from "./generate";
import { prepareSource, sourceParts, usableSource } from "./source";
import { LessonStoreError, PracticeLockedError, lessonStore } from "./store";

class LessonRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

async function asPlayer(action: (ownerId: string) => Promise<Response>) {
  try {
    const access = await getLearningAccess();
    if (access.status === "onboarding") return json({ message: "Finish setting up your player profile first.", code: "onboarding_required" }, 403);
    if (access.status === "guest") return json({ message: "Sign in or start as a guest to use saved lessons." }, 401);
    if (access.status !== "authenticated") return json({ message: "Player authentication is unavailable." }, 503);
    return await action(access.userId);
  } catch (error) {
    if (error instanceof LessonRequestError || error instanceof JsonRequestError) return json({ message: error.message }, error.status);
    if (error instanceof PracticeLockedError) return json({ message: error.message }, 409);
    if (error instanceof LessonStoreError || error instanceof DocumentStoreError) {
      return json({ message: "Lesson storage is unavailable. Try again later." }, 503);
    }
    return json({ message: "The lesson request could not be completed." }, 500);
  }
}

async function sourceText(ownerId: string, input: z.output<typeof lessonRequestSchema>) {
  if (input.source === "text") return prepareSource(input.text, input.source);
  const job = await documentStore(ownerId).find(input.documentId);
  if (job?.status !== "completed" || !job.extracted_text) {
    throw new LessonRequestError("Completed PDF extraction not found.", 404);
  }
  const text = sourceParts(prepareSource(job.extracted_text, input.source))[input.part - 1];
  if (text === undefined) throw new LessonRequestError("Choose a part of this PDF.", 422);
  return text;
}

export async function createLesson(request: Request) {
  if (!isSameOriginRequest(request.headers)) return json({ message: "Open this lesson from ScrollSensei." }, 403);
  return asPlayer(async (ownerId) => {
    if (!liveAiEnabled()) return json({ message: "New lesson generation is paused. Try the free demo lesson." }, 503);
    const input = await readJsonInput(request, lessonRequestSchema, 48 * 1024);
    const source = await sourceText(ownerId, input);
    if (source.length > maxSourceChars) throw new LessonRequestError("Use an excerpt of up to 12,000 characters to generate a lesson.", 422);
    if (!usableSource(source)) throw new LessonRequestError(`Add at least ${minSourceChars} characters of readable source text.`, 422);

    const store = lessonStore(ownerId);
    const hash = createHash("sha256").update(source).digest("hex");
    const reservation = await store.reserve(hash, lessonVersions[input.output], input.source === "pdf" ? input.documentId : null);
    const id = reservation.lesson_id;
    if (!id) {
      if (reservation.refusal === "profile_required") throw new LessonRequestError("Set up a player profile first.", 403);
      if (reservation.refusal === "document_unavailable") throw new LessonRequestError("Completed PDF extraction not found.", 404);
      if (reservation.refusal === "active_lesson") throw new LessonRequestError("Another lesson is still generating.", 409);
      throw new LessonRequestError("The daily lesson limit has been reached. Try again later.", 429);
    }
    if (!reservation.is_new) {
      const existing = await store.status(id);
      if (!existing) throw new LessonStoreError();
      return json(existing, existing.status === "generating" ? 202 : 200);
    }

    let generated;
    try {
      generated = await generateLearningContent(source, input.output);
    } catch (error) {
      if (!(error instanceof LessonGenerationError)) throw error;
      return json(await store.fail(id, error.failure));
    }
    if (await store.complete(id, generated)) return json({ id, status: "completed" }, 201);

    const existing = await store.status(id);
    if (!existing) throw new LessonStoreError();
    return json(existing, existing.status === "generating" ? 202 : 200);
  });
}

export async function listLessons() {
  return asPlayer(async (ownerId) => json(await lessonStore(ownerId).list()));
}

export async function readLessonStatus(id: string) {
  return asPlayer(async (ownerId) => {
    const status = z.uuid().safeParse(id).success && await lessonStore(ownerId).status(id);
    return status ? json(status) : json({ message: "Lesson not found." }, 404);
  });
}

export async function answerLesson(request: Request, lessonId: string) {
  if (!isSameOriginRequest(request.headers)) return json({ message: "Open this lesson from ScrollSensei." }, 403);
  return asPlayer(async (ownerId) => {
    if (!z.uuid().safeParse(lessonId).success) return json({ message: "Lesson not found." }, 404);
    const { questionId, choiceIndex } = await readJsonInput(request, answerRequestSchema, 1024);
    const answer = await lessonStore(ownerId).answer(lessonId, questionId, choiceIndex);
    return answer ? json(answer) : json({ message: "Lesson question not found." }, 404);
  });
}

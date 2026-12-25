import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { DocumentStoreError, documentStore } from "../documents/store";
import { isSameOriginRequest } from "../http/origin";
import { getProfileAccess } from "../supabase/profiles";
import { answerRequestSchema, lessonRequestSchema, maxSourceChars, minSourceChars, type LessonInput } from "./contracts";
import { generateLearningContent, LessonGenerationError, lessonVersion, prepareSource, usableSource } from "./generate";
import { LessonStoreError, lessonStore } from "./store";

class LessonRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

async function asPlayer(action: (ownerId: string) => Promise<Response>) {
  try {
    const access = await getProfileAccess();
    if (access.status === "guest") return json({ message: "Start as a guest to use learning lessons." }, 401);
    if (access.status !== "authenticated") return json({ message: "Player authentication is unavailable." }, 503);
    return await action(access.userId);
  } catch (error) {
    if (error instanceof LessonRequestError) return json({ message: error.message }, error.status);
    if (error instanceof LessonStoreError || error instanceof DocumentStoreError) {
      return json({ message: "Lesson storage is unavailable. Try again later." }, 503);
    }
    return json({ message: "The lesson request could not be completed." }, 500);
  }
}

async function readInput<T>(request: Request, schema: z.ZodType<T>) {
  if (!isSameOriginRequest(request)) throw new LessonRequestError("Open this lesson from ScrollSensei.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new LessonRequestError("Send the lesson request as JSON.", 415);
  }
  const maxBodyBytes = 48 * 1024;
  if (Number(request.headers.get("content-length")) > maxBodyBytes) throw new LessonRequestError("The lesson request is too large.", 413);
  if (!request.body) throw new LessonRequestError("The lesson request is empty.", 400);

  const reader = request.body.getReader();
  const signal = AbortSignal.timeout(8_000);
  const stop = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (signal.aborted) throw new LessonRequestError("The lesson request timed out.", 408);
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) throw new LessonRequestError("The lesson request is too large.", 413);
      chunks.push(value);
    }
  } catch (error) {
    stop();
    if (error instanceof LessonRequestError) throw error;
    throw new LessonRequestError("The lesson request could not be read.", 400);
  } finally {
    signal.removeEventListener("abort", stop);
    reader.releaseLock();
  }

  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)));
  } catch {
    throw new LessonRequestError("Send a valid JSON lesson request.", 400);
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new LessonRequestError("Check the lesson request and try again.", 422);
  return parsed.data;
}

async function sourceText(ownerId: string, input: LessonInput) {
  if (input.source === "text") return prepareSource(input.text, input.source);
  const job = await documentStore(ownerId).find(input.documentId);
  if (job?.status !== "completed" || !job.extracted_text) {
    throw new LessonRequestError("Completed PDF extraction not found.", 404);
  }
  return prepareSource(job.extracted_text, input.source);
}

export async function createLesson(request: Request) {
  return asPlayer(async (ownerId) => {
    const input = await readInput(request, lessonRequestSchema);
    const source = await sourceText(ownerId, input);
    if (source.length > maxSourceChars) throw new LessonRequestError("Use an excerpt of up to 12,000 characters to generate a lesson.", 422);
    if (!usableSource(source)) throw new LessonRequestError(`Add at least ${minSourceChars} characters of readable source text.`, 422);

    const store = lessonStore(ownerId);
    const hash = createHash("sha256").update(source).digest("hex");
    const reservation = await store.reserve(hash, lessonVersion, input.source === "pdf" ? input.documentId : null);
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
      generated = await generateLearningContent(source);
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
  return asPlayer(async (ownerId) => {
    if (!z.uuid().safeParse(lessonId).success) return json({ message: "Lesson not found." }, 404);
    const { questionId, choiceIndex } = await readInput(request, answerRequestSchema);
    const answer = await lessonStore(ownerId).answer(lessonId, questionId, choiceIndex);
    return answer ? json(answer) : json({ message: "Lesson question not found." }, 404);
  });
}

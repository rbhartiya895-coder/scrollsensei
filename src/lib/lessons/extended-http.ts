import "server-only";

import { z } from "zod";
import { liveAiEnabled } from "../deployment";
import { JsonRequestError } from "../http/json";
import { isSameOriginRequest } from "../http/origin";
import { SarvamError } from "../sarvam/client";
import { getLearningAccess } from "../supabase/profiles";
import { extendedLessonStore } from "./extended-store";
import { lessonStore } from "./store";

export class ExtendedRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export function privateJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

type LessonAccess = {
  ownerId: string;
  store: ReturnType<typeof extendedLessonStore>;
  lessons: ReturnType<typeof lessonStore>;
};

export async function withOwnedLesson(request: Request, lessonId: string, action: (access: LessonAccess) => Promise<Response>) {
  if (request.method !== "GET" && !isSameOriginRequest(request.headers)) {
    return privateJson({ message: "Open this lesson from ScrollSensei." }, 403);
  }
  if (!z.uuid().safeParse(lessonId).success) return privateJson({ message: "Lesson not found." }, 404);
  try {
    const access = await getLearningAccess();
    if (access.status === "onboarding") return privateJson({ message: "Finish setting up your player profile first.", code: "onboarding_required" }, 403);
    if (access.status === "guest") return privateJson({ message: "Sign in to use this lesson." }, 401);
    if (access.status !== "authenticated") return privateJson({ message: "Player authentication is unavailable." }, 503);
    const lessons = lessonStore(access.userId);
    const status = await lessons.status(lessonId);
    if (status?.status !== "completed") return privateJson({ message: "Lesson not found." }, 404);
    return await action({ ownerId: access.userId, lessons, store: extendedLessonStore(access.userId, lessonId) });
  } catch (error) {
    if (error instanceof JsonRequestError || error instanceof ExtendedRequestError) return privateJson({ message: error.message }, error.status);
    if (error instanceof SarvamError) {
      if (error.code === "timeout") return privateJson({ message: "Sarvam timed out. Try again shortly." }, 504);
      if (error.code === "rate_limit") return privateJson({ message: "Sarvam is busy. Try again shortly." }, 429);
      if (error.code === "authentication" || error.code === "quota") {
        return privateJson({ message: "Sarvam refused access for this feature. Try again after access is restored." }, 503);
      }
      return privateJson({ message: "Sarvam could not complete this request." }, 502);
    }
    return privateJson({ message: "Lesson services are temporarily unavailable." }, 503);
  }
}

export function requireLiveAi() {
  if (!liveAiEnabled()) throw new ExtendedRequestError("New AI requests are paused. The free demo is available.", 503);
}

export function requireReservation(reservation: Awaited<ReturnType<LessonAccess["store"]["reserve"]>>) {
  if (reservation.request_id) return reservation.request_id;
  if (reservation.refusal === "lesson_unavailable") throw new ExtendedRequestError("Lesson not found.", 404);
  if (reservation.refusal === "active_job") throw new ExtendedRequestError("This feature is busy. Try again shortly.", 409);
  throw new ExtendedRequestError("The daily limit for this feature has been reached.", 429);
}

export async function runReserved<T>(
  store: LessonAccess["store"], id: string, work: () => Promise<T>, cache = false,
) {
  let result: T;
  try {
    result = await work();
  } catch (error) {
    await store.finish(id, "failed").catch(() => {});
    throw error;
  }
  await store.finish(id, "completed", cache ? result : null);
  return result;
}

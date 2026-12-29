import "server-only";

import { voiceCoachEnabled } from "../deployment";
import { isSameOriginRequest } from "../http/origin";
import { SarvamError } from "../sarvam/client";
import { requestVoiceAgentUrl } from "../sarvam/voice-agent";
import { coachHeader, type CoachProblem } from "./coach-contracts";
import { privateJson, withOwnedLesson } from "./extended-http";

type OwnedLesson = (request: Request, lessonId: string,
  action: (access: { store: CoachStore }) => Promise<Response>) => Promise<Response>;
type CoachStore = {
  reserve(operation: "voice_coach"): Promise<{ request_id: string | null; refusal: string | null }>;
  finish(requestId: string, status: "completed" | "failed"): Promise<void>;
  finishCoach(): Promise<void>;
};

function refuse(code: CoachProblem, message: string, status: number) {
  return privateJson({ code, message }, status);
}

/** The path the official SDK builds from its placeholder IDs. Their values are ignored. */
function isUrlPath(path: string[]) {
  return path.length === 7 && path[0] === "orgs" && path[2] === "workspaces" && path[4] === "apps" && path[6] === "url";
}

/** Gives the SDK a single-use socket address in Sarvam's own response shape. */
export async function openCoachSession(request: Request, lessonId: string, path: string[], owned: OwnedLesson = withOwnedLesson) {
  if (!isUrlPath(path)) return privateJson({ message: "Not found." }, 404);
  // This GET spends a daily session, so it needs the app's own header as well as the same-origin check.
  if (request.headers.get(coachHeader) !== "1" || !isSameOriginRequest(request.headers, { polling: true })) {
    return privateJson({ message: "Open this lesson from ScrollSensei." }, 403);
  }
  if (!voiceCoachEnabled()) return refuse("paused", "Live practice with Sensei is paused.", 503);

  return owned(request, lessonId, async ({ store }) => {
    const reservation = await store.reserve("voice_coach");
    if (!reservation.request_id) {
      if (reservation.refusal === "lesson_unavailable") return privateJson({ message: "Lesson not found." }, 404);
      return reservation.refusal === "active_job"
        ? refuse("busy", "Sensei is busy with another reader. Try again shortly.", 409)
        : refuse("limit", "Today’s live practice has been used.", 429);
    }
    try {
      return privateJson(await requestVoiceAgentUrl(request.signal));
    } catch (error) {
      await store.finish(reservation.request_id, "failed").catch(() => {});
      // The code is a fixed word, never a provider message, address or credential.
      console.error("Voice coach could not open a session:", error instanceof SarvamError ? error.code : "unexpected");
      return refuse("unavailable", "Sensei could not be reached. Try again later.", 502);
    }
  });
}

/** Frees the reader's place when a session ends. An abandoned one expires by itself. */
export async function closeCoachSession(request: Request, lessonId: string, owned: OwnedLesson = withOwnedLesson) {
  return owned(request, lessonId, async ({ store }) => {
    await store.finishCoach();
    return privateJson({ finished: true });
  });
}

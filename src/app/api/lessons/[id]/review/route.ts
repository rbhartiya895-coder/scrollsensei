import { readJsonInput } from "@/lib/http/json";
import { privateJson, requireLiveAi, requireReservation, runReserved, withOwnedLesson } from "@/lib/lessons/extended-http";
import { recallReviewRequest } from "@/lib/lessons/review-contracts";
import { recommendRecallReview } from "@/lib/sarvam/prism-review";

export const maxDuration = 45;
type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  return withOwnedLesson(request, id, async ({ store, lessons }) => {
    if (process.env.ENABLE_LIVE_AI?.trim() !== "true" || process.env.ENABLE_PRISM_REVIEW !== "true") {
      return privateJson({ code: "paused", message: "Targeted recall review is paused." }, 503);
    }
    requireLiveAi();
    const input = await readJsonInput(request, recallReviewRequest, 8_192);
    const opened = await lessons.open(id);
    if (!opened) return privateJson({ message: "Lesson not found." }, 404);
    const requestId = requireReservation(await store.reserve("prism_review"));
    return privateJson(await runReserved(store, requestId, async () => {
      const { review } = await recommendRecallReview(opened.lesson, input);
      return review;
    }));
  });
}

import { readJsonInput } from "@/lib/http/json";
import { ExtendedRequestError, privateJson, requireLiveAi, requireReservation, runReserved, withOwnedLesson } from "@/lib/lessons/extended-http";
import { feedbackRequest, noteRequest } from "@/lib/lessons/voice-contracts";
import { coachRecall, readVoiceRecording } from "@/lib/lessons/voice-server";
import { transcribeVoice } from "@/lib/sarvam/sprint-rest";

export const maxDuration = 60;
type Context = { params: Promise<{ id: string; action: string }> };

export async function POST(request: Request, context: Context) {
  const { id, action } = await context.params;
  return withOwnedLesson(request, id, async ({ store, lessons }) => {
    if (action !== "recall" && action !== "dictate" && action !== "feedback") {
      throw new ExtendedRequestError("Voice exercise not found.", 404);
    }
    requireLiveAi();

    if (action === "feedback") {
      const { transcript, language } = await readJsonInput(request, feedbackRequest, 20 * 1024);
      const opened = await lessons.open(id);
      if (!opened) throw new ExtendedRequestError("Lesson not found.", 404);
      const reserved = requireReservation(await store.reserve("feedback"));
      return privateJson(await runReserved(store, reserved, () => coachRecall(opened.lesson, transcript, language)));
    }

    const recording = await readVoiceRecording(request);
    const reserved = requireReservation(await store.reserve(action));
    return privateJson(await runReserved(store, reserved, async () => {
      if (action === "recall") {
        const { transcript } = await transcribeVoice("recall", recording);
        if (!transcript) throw new ExtendedRequestError("No speech was detected. Try recording again.", 422);
        return { text: transcript };
      }

      const result = await transcribeVoice("dictate", recording);
      if (!result.transcript) throw new ExtendedRequestError("No speech was detected. Try recording again.", 422);
      return {
        text: result.text,
        warning: result.degraded ? "Dictate could not finish cleaning this clip. Review the raw transcript before saving." : undefined,
      };
    }));
  });
}

export async function PUT(request: Request, context: Context) {
  const { id, action } = await context.params;
  return withOwnedLesson(request, id, async ({ store }) => {
    if (action !== "notes") throw new ExtendedRequestError("Voice Notes not found.", 404);
    const { text } = await readJsonInput(request, noteRequest, 20 * 1024);
    return privateJson(await store.saveNote(text));
  });
}

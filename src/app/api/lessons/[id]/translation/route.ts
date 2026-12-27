import { ExtendedRequestError, privateJson, requireLiveAi, requireReservation, runReserved, withOwnedLesson } from "@/lib/lessons/extended-http";
import { lessonLanguageSchema } from "@/lib/lessons/languages";
import { cachedTranslation, translateLesson, translationKey } from "@/lib/lessons/translation";

export const maxDuration = 120;
type Context = { params: Promise<{ id: string }> };

async function handle(request: Request, context: Context) {
  const { id } = await context.params;
  return withOwnedLesson(request, id, async ({ store, lessons }) => {
    const language = lessonLanguageSchema.safeParse(new URL(request.url).searchParams.get("lang"));
    if (!language.success) throw new ExtendedRequestError("Choose a supported language.", 422);
    const opened = await lessons.open(id);
    if (!opened) throw new ExtendedRequestError("Lesson not found.", 404);
    const { lesson } = opened;
    const key = translationKey(lesson, language.data);
    const read = async () => cachedTranslation(lesson, await store.translation(key), language.data);
    const existing = await read();
    if (existing || request.method === "GET") return privateJson({ lesson: existing });

    requireLiveAi();
    const reservation = await store.reserve("translation", key);
    if (reservation.refusal === "cached") return privateJson({ lesson: await read() });

    const translated = await runReserved(store, requireReservation(reservation), () => translateLesson(lesson, language.data), true);
    return privateJson({ lesson: translated }, 201);
  });
}

export const GET = handle;
export const POST = handle;

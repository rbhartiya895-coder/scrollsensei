import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { blitzState, type BlitzAction } from "./blitz";

export class BlitzConflict extends Error {}

export async function chapterBlitz(ownerId: string, lessonId: string, input: BlitzAction | { action: "status" }) {
  const db = createServiceClient();
  if (!db) throw new Error("Blitz storage is unavailable.");
  const { data, error } = await db.rpc("chapter_blitz", {
    p_owner_id: ownerId, p_lesson_id: lessonId, p_action: input.action,
    ...(input.action === "save" ? { p_question_id: input.questionId, p_choice_index: input.choiceIndex } : {}),
  });
  if (error?.code === "PT409") throw new BlitzConflict(error.message);
  if (error) throw new Error("Blitz storage is unavailable.");
  return data === null ? null : blitzState.parse(data);
}

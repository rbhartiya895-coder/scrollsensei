import "server-only";

import { createServiceClient } from "../supabase/service";
import { LessonStoreError } from "./store";

type Operation = "translation" | "recall" | "feedback" | "dictate" | "prism_review" | "voice_coach";
type Reservation = { request_id: string | null; refusal: "lesson_unavailable" | "cached" | "active_job" | "daily_limit" | null };

export function extendedLessonStore(ownerId: string, lessonId: string) {
  const db = createServiceClient();
  if (!db) throw new LessonStoreError();

  return {
    async translation(sourceHash: string): Promise<unknown> {
      const { data, error } = await db.from("lesson_ai_requests").select("result")
        .eq("owner_id", ownerId).eq("lesson_id", lessonId).eq("operation", "translation")
        .eq("source_hash", sourceHash).eq("status", "completed").maybeSingle();
      if (error) throw new LessonStoreError();
      return data?.result ?? null;
    },
    async reserve(operation: Operation, sourceHash: string | null = null) {
      const { data, error } = await db.rpc("reserve_lesson_ai", {
        p_owner_id: ownerId, p_lesson_id: lessonId, p_operation: operation, p_source_hash: sourceHash,
      }).single<Reservation>();
      if (error || !data) throw new LessonStoreError();
      return data;
    },
    async finish(requestId: string, status: "completed" | "failed", result: unknown = null) {
      const { data, error } = await db.from("lesson_ai_requests").update({ status, result })
        .eq("owner_id", ownerId).eq("lesson_id", lessonId).eq("id", requestId).eq("status", "running")
        .gt("expires_at", new Date().toISOString()).select("id").maybeSingle();
      if (error || !data) throw new LessonStoreError();
    },
    /** The SDK never sees a request ID, and a player has at most one running session. */
    async finishCoach() {
      const { error } = await db.from("lesson_ai_requests").update({ status: "completed" })
        .eq("owner_id", ownerId).eq("lesson_id", lessonId).eq("operation", "voice_coach").eq("status", "running");
      if (error) throw new LessonStoreError();
    },
    async note() {
      const { data, error } = await db.from("lesson_voice_notes").select("text,updated_at")
        .eq("owner_id", ownerId).eq("lesson_id", lessonId).maybeSingle();
      if (error) throw new LessonStoreError();
      return data ? { text: data.text as string, updatedAt: data.updated_at as string } : null;
    },
    async saveNote(text: string) {
      const { data, error } = await db.from("lesson_voice_notes").upsert({
        owner_id: ownerId, lesson_id: lessonId, text, updated_at: new Date().toISOString(),
      }, { onConflict: "lesson_id,owner_id" }).select("text,updated_at").single();
      if (error || !data) throw new LessonStoreError();
      return { text: data.text as string, updatedAt: data.updated_at as string };
    },
  };
}

import "server-only";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { createServiceClient } from "../supabase/service";
import { choiceIndex, lessonContentSchema, narrationSegment, questionContentSchema, type ChapterReward, type LessonLibrary, type LessonStatus } from "./contracts";
import type { generateLearningContent, LessonFailure } from "./generate";

const failureMessages = {
  insufficient_source: "Add more readable source text to create a lesson.",
  invalid_output: "The generated lesson could not be verified. Try again or use a more detailed passage.",
  unavailable: "Lesson generation is temporarily unavailable. Try again later.",
  timed_out: "Lesson generation timed out. Try again when you’re ready.",
} satisfies Record<LessonFailure, string>;

type Reservation = { lesson_id: string | null; is_new: boolean;
  refusal: "profile_required" | "document_unavailable" | "active_lesson" | "daily_limit" | null };
type StatusRow = { id: string; status: "generating" | "completed" | "failed"; expires_at: string; failure: LessonFailure | null };
type QuestionRow = { id: string; prompt: string; choices: string[]; difficulty: string; correct_index: number; explanation: string;
  lesson_question_answers: { selected_index: number } | null };

const feedbackSchema = z.strictObject({ selected_index: choiceIndex, correct_index: choiceIndex, explanation: z.string().min(1).max(280) });

function feedback(data: unknown) {
  const parsed = feedbackSchema.safeParse(data);
  if (!parsed.success) throw new LessonStoreError();
  const { selected_index, correct_index, explanation } = parsed.data;
  return { selectedIndex: selected_index, correctIndex: correct_index, explanation };
}

function prepareQuestion(question: Awaited<ReturnType<typeof generateLearningContent>>["lesson"]["questions"][number]) {
  const { prompt, choices, correctIndex, difficulty, explanation } = question;
  const ordered = choices.map((text, index) => ({ text, correct: index === correctIndex }));
  for (let index = ordered.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1);
    [ordered[index], ordered[swap]] = [ordered[swap], ordered[index]];
  }
  return { prompt, choices: ordered.map(({ text }) => text), correctIndex: ordered.findIndex(({ correct }) => correct), difficulty, explanation };
}

export class LessonStoreError extends Error {}
export class PracticeLockedError extends Error {}

export function lessonStore(ownerId: string) {
  const db = createServiceClient();
  if (!db) throw new LessonStoreError();

  return {
    async reserve(hash: string, version: number, documentId: string | null) {
      const { data, error } = await db.rpc("reserve_lesson", {
        p_owner_id: ownerId, p_source_hash: hash, p_version: version, p_document_id: documentId,
      }).single<Reservation>();
      if (error || !data) throw new LessonStoreError();
      return data;
    },
    async status(id: string): Promise<LessonStatus | null> {
      const { data, error } = await db.from("lessons").select("id,status,expires_at,failure")
        .eq("owner_id", ownerId).eq("id", id).maybeSingle<StatusRow>();
      if (error) throw new LessonStoreError();
      if (!data) return null;
      if (data.status === "generating" && Date.parse(data.expires_at) <= Date.now()) {
        return { id, status: "failed", message: failureMessages.timed_out };
      }
      return data.status === "failed"
        ? { id, status: "failed", message: failureMessages[data.failure ?? "unavailable"] }
        : { id, status: data.status };
    },
    async list(): Promise<LessonLibrary> {
      const { data, error } = await db.from("lessons").select("id,title,topic,status,expires_at")
        .eq("owner_id", ownerId).in("status", ["completed", "generating"])
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(31);
      if (error) throw new LessonStoreError();
      const active = data.find((row) => row.status === "generating" && Date.parse(row.expires_at) > Date.now());
      const lessons = data.flatMap(({ id, title, topic, status }) => status === "completed" ? [{ id, title, topic }] : []);
      return { lessons: lessons.slice(0, 30), pendingId: active?.id ?? null };
    },
    async complete(id: string, result: Awaited<ReturnType<typeof generateLearningContent>>) {
      const { lesson, model, usage } = result;
      const totals = usage.length === result.attempts ? usage.reduce((sum, use) => ({
        prompt: sum.prompt + use.prompt_tokens,
        completion: sum.completion + use.completion_tokens,
        total: sum.total + use.total_tokens,
      }), { prompt: 0, completion: 0, total: 0 }) : null;
      const { data, error } = await db.rpc("complete_lesson", {
        p_owner_id: ownerId, p_lesson_id: id,
        p_lesson: {
          title: lesson.title, topic: lesson.topic, practicalAction: lesson.practicalAction,
          narration: lesson.narration.map(({ language, text }) => ({ language, text })),
          takeaways: lesson.takeaways.map(({ text }) => text),
        },
        p_questions: lesson.questions.map(prepareQuestion),
        p_model: model, p_prompt_tokens: totals?.prompt ?? null,
        p_completion_tokens: totals?.completion ?? null, p_total_tokens: totals?.total ?? null,
      });
      if (error) throw new LessonStoreError();
      return data === true;
    },
    async fail(id: string, failure: LessonFailure) {
      const { error } = await db.from("lessons").update({ status: "failed", failure })
        .eq("owner_id", ownerId).eq("id", id).eq("status", "generating");
      if (error) throw new LessonStoreError();
      return { id, status: "failed", message: failureMessages[failure] } as const;
    },
    async narration(id: string) {
      const { data, error } = await db.from("lessons").select("narration")
        .eq("owner_id", ownerId).eq("id", id).eq("status", "completed").maybeSingle();
      if (error) throw new LessonStoreError();
      if (!data) return null;
      const parsed = z.array(narrationSegment).min(4).max(6).safeParse(data.narration);
      if (!parsed.success) throw new LessonStoreError();
      return parsed.data;
    },
    /** Only for display, so a failed read never blocks the lesson. The database applies the reward itself. */
    async chapterReward(id: string): Promise<ChapterReward | null> {
      const { data, error } = await db.from("chapter_completions").select("earned_elo,previous_elo")
        .eq("owner_id", ownerId).eq("lesson_id", id).maybeSingle();
      return !error && data && data.earned_elo > 0 ? { earnedElo: data.earned_elo, previousElo: data.previous_elo } : null;
    },
    async markRead(id: string) {
      const { data, error } = await db.from("lessons").update({ read_at: new Date().toISOString() })
        .eq("owner_id", ownerId).eq("id", id).eq("status", "completed").is("read_at", null)
        .select("id").maybeSingle();
      if (error) throw new LessonStoreError();
      if (data) return true;
      const existing = await db.from("lessons").select("read_at")
        .eq("owner_id", ownerId).eq("id", id).eq("status", "completed").maybeSingle();
      if (existing.error) throw new LessonStoreError();
      return Boolean(existing.data?.read_at);
    },
    async open(id: string) {
      const row = await db.from("lessons").select("title,topic,narration,takeaways,practical_action,read_at")
        .eq("owner_id", ownerId).eq("id", id).eq("status", "completed").maybeSingle();
      if (row.error) throw new LessonStoreError();
      if (!row.data) return null;
      const { title, topic, narration, takeaways, practical_action } = row.data;
      const lesson = lessonContentSchema.safeParse({ title, topic, narration, takeaways, practicalAction: practical_action });
      const result = await db.from("lesson_questions")
        .select("id,prompt,choices,difficulty,correct_index,explanation,lesson_question_answers(selected_index)")
        .eq("lesson_id", id).order("position").returns<QuestionRow[]>();
      if (!lesson.success || result.error || result.data.length !== 5) throw new LessonStoreError();

      return {
        lesson: { id, ...lesson.data, questions: result.data.map(({ id, prompt, choices, difficulty }) => {
          const parsed = questionContentSchema.safeParse({ prompt, choices, difficulty });
          if (!parsed.success) throw new LessonStoreError();
          return { id, ...parsed.data };
        }) },
        read: Boolean(row.data.read_at),
        answers: Object.fromEntries(result.data.flatMap((question) => question.lesson_question_answers ? [[question.id, feedback({
          selected_index: question.lesson_question_answers.selected_index,
          correct_index: question.correct_index, explanation: question.explanation,
        })]] : [])),
      };
    },
    async answer(lessonId: string, questionId: string, choiceIndex: number) {
      const { data, error } = await db.rpc("answer_lesson_question", {
        p_owner_id: ownerId, p_lesson_id: lessonId, p_question_id: questionId, p_choice_index: choiceIndex,
      }).maybeSingle();
      if (error?.code === "PT409") throw new PracticeLockedError(error.message);
      if (error) throw new LessonStoreError();
      return data ? feedback(data) : null;
    },
  };
}

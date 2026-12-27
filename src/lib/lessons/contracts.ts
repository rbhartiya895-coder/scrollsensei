import { z } from "zod";
import type { SpeechSegment } from "../audio/contracts";

export const minSourceChars = 120;
export const maxSourceChars = 12_000;

export const lessonRequestSchema = z.discriminatedUnion("source", [
  z.strictObject({ source: z.literal("text"), text: z.string().max(maxSourceChars) }),
  z.strictObject({ source: z.literal("pdf"), documentId: z.uuid() }),
]);

export const choiceIndex = z.int().min(0).max(3);
export const answerRequestSchema = z.strictObject({ questionId: z.uuid(), choiceIndex });
export const difficulty = z.enum(["easy", "medium", "hard"]);

export const narrationSegment = z.strictObject({
  language: z.enum(["en", "hi"]),
  text: z.string().trim().min(1).max(1_500),
});

export const lessonContentSchema = z.strictObject({
  title: z.string().trim().min(1).max(100),
  topic: z.string().trim().min(1).max(100),
  narration: z.array(narrationSegment).min(4).max(6),
  takeaways: z.array(z.string().trim().min(1).max(240)).length(3),
  practicalAction: z.string().trim().min(1).max(320),
});

export const questionContentSchema = z.strictObject({
  prompt: z.string().trim().min(1).max(280),
  choices: z.array(z.string().trim().min(1).max(140)).length(4),
  difficulty,
});

export type LessonInput = z.infer<typeof lessonRequestSchema>;
export type LessonContent = z.infer<typeof lessonContentSchema>;
export type LessonQuestion = z.infer<typeof questionContentSchema> & { id: string };
export type LessonCard = Pick<LessonContent, "title" | "topic"> & { id: string };
export type LessonLibrary = { lessons: LessonCard[]; pendingId: string | null };
export type VisibleLesson = Omit<LessonContent, "narration"> & { narration: SpeechSegment[] };
export type LessonView = VisibleLesson & { id: string; questions: LessonQuestion[] };
export type AnswerFeedback = { selectedIndex: number; correctIndex: number; explanation: string };

export type LessonStatus =
  | { id: string; status: "generating" }
  | { id: string; status: "completed" }
  | { id: string; status: "failed"; message: string };

import { z } from "zod";
import { lessonLanguageSchema } from "./languages";

export const recallReviewRequest = z.strictObject({
  transcript: z.string().trim().min(15).max(1_200),
  language: lessonLanguageSchema,
});

export type RecallReviewRequest = z.infer<typeof recallReviewRequest>;
export type RecallReview = { mode: "general" } | { mode: "targeted"; takeawayIndex: 0 | 1 | 2 };

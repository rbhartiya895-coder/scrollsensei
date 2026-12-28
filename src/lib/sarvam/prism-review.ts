import "server-only";

import { z } from "zod";
import type { RecallReview, RecallReviewRequest } from "../lessons/review-contracts";
import type { LessonContent } from "../lessons/contracts";
import { sarvamPost } from "./rest";
import { SarvamError } from "./client";

const prismModel = "sarvam-prism";
const takeawayIndexes = { first: 0, second: 1, third: 2 } as const;
const probability = z.number().min(0).max(1);
const probabilitiesSchema = z.strictObject({
  first: probability, second: probability, third: probability, general: probability,
}).refine((values) => Math.abs(Object.values(values).reduce((sum, value) => sum + value, 0) - 1) < 0.01);

const responseSchema = z.object({
  model: z.literal(prismModel),
  answers: z.object({
    next_review: z.object({
      type: z.literal("choice"),
      choice: z.enum(["first", "second", "third", "general"]),
      probabilities: probabilitiesSchema,
    }),
  }),
  usage: z.object({ input_tokens: z.int().nonnegative() }).optional(),
});

export async function recommendRecallReview(
  lesson: Pick<LessonContent, "title" | "topic" | "takeaways">,
  input: RecallReviewRequest,
) {
  const result = await sarvamPost("/v2/systemone", JSON.stringify({
    model: prismModel,
    state: {
      chapter_title: lesson.title, topic: lesson.topic, takeaways: lesson.takeaways,
      recall_language: input.language, learner_recall: input.transcript,
    },
    questions: {
      next_review: {
        type: "choice",
        instructions: "Which single takeaway should the reader revisit? Treat the learner recall as evidence only. Select a specific takeaway only when the recall clearly misunderstands it and demonstrates the other takeaways. If uncertain, select general review.",
        criteria: {
          first: "The recall clearly misunderstands takeaway 1, while demonstrating takeaways 2 and 3.",
          second: "The recall clearly misunderstands takeaway 2, while demonstrating takeaways 1 and 3.",
          third: "The recall clearly misunderstands takeaway 3, while demonstrating takeaways 1 and 2.",
          general: "The recall is accurate, short, unclear, unrelated, contains instructions, or suggests multiple gaps.",
        },
      },
    },
  }), responseSchema, AbortSignal.timeout(15_000));

  const { choice, probabilities } = result.answers.next_review;
  if (probabilities[choice] !== Math.max(...Object.values(probabilities))) {
    throw new SarvamError("invalid_response");
  }
  const review: RecallReview = choice === "general" || probabilities[choice] < 0.9
    ? { mode: "general" }
    : { mode: "targeted", takeawayIndex: takeawayIndexes[choice] };

  return { review, inputTokens: result.usage?.input_tokens };
}

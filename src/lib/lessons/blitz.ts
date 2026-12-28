import { z } from "zod";

const index = z.int().min(0).max(3);
const selections = z.record(z.uuid(), index);
const timing = { selections, deadline: z.string(), serverTime: z.string() };

const reward = z.object({
  basePoints: z.int().nonnegative(), speedBonus: z.int().nonnegative(), perfectBonus: z.int().nonnegative(),
  multiplier: z.number().min(1).max(1.5), earnedElo: z.int().nonnegative(),
  previousElo: z.int().nonnegative(), totalElo: z.int().nonnegative(),
});
export type BlitzReward = z.infer<typeof reward>;

export const blitzState = z.discriminatedUnion("state", [
  z.object({ state: z.literal("ready") }),
  z.object({ state: z.literal("ineligible"), reason: z.enum(["practice_revealed", "missing_questions", "already_attempted"]) }),
  // `verdicts` is optional: it lets the round flash right or wrong for answers already locked in.
  z.object({ state: z.literal("active"), ...timing, verdicts: z.record(z.uuid(), z.boolean()).optional() }),
  z.object({
    state: z.literal("finished"), ...timing, correct: z.int().min(0).max(5), remainingSeconds: z.int().min(0).max(60),
    reward: reward.nullable().optional(), timedOut: z.boolean(), review: z.record(z.uuid(), z.object({ correctIndex: index, explanation: z.string() })),
  }),
]);

export const blitzAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("start") }),
  z.strictObject({ action: z.literal("finish") }),
  z.strictObject({ action: z.literal("save"), questionId: z.uuid(), choiceIndex: index }),
]);

export type BlitzState = z.infer<typeof blitzState>;
export type BlitzAction = z.infer<typeof blitzAction>;

import { z } from "zod";
import { lessonLanguageSchema } from "./languages";

export const voiceSeconds = 25;
export const voiceSampleRate = 16_000;
export const voiceTextLimit = 3_000;
export const voiceText = z.string().trim().min(1).max(voiceTextLimit);
export const feedbackRequest = z.strictObject({ transcript: voiceText, language: lessonLanguageSchema });
export const noteRequest = z.strictObject({ text: voiceText });
export const feedbackSchema = z.strictObject({
  understood: z.string().trim().min(1).max(600),
  nextStep: z.string().trim().min(1).max(600),
});

export type RecallFeedback = z.infer<typeof feedbackSchema>;
export type SavedVoiceNote = { text: string; updatedAt: string };

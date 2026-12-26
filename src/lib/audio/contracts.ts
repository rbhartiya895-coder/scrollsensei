import { z } from "zod";

export const narrationLanguages = {
  en: "en-IN", hi: "hi-IN", bn: "bn-IN", gu: "gu-IN", kn: "kn-IN", ml: "ml-IN",
  mr: "mr-IN", or: "od-IN", pa: "pa-IN", ta: "ta-IN", te: "te-IN",
} as const;

export type NarrationLanguage = keyof typeof narrationLanguages;
export type SpeechSegment = { language: NarrationLanguage; text: string };

export const narrationAudioSchema = z.strictObject({
  duration: z.number().positive().max(400),
  segmentStarts: z.array(z.number().nonnegative()).min(1).max(6),
  waveform: z.array(z.int().min(0).max(100)).length(96),
}).refine(({ duration, segmentStarts }) => segmentStarts[0] === 0 &&
  segmentStarts.every((start, index) => start < duration && (!index || start > segmentStarts[index - 1])));

export type NarrationAudio = z.infer<typeof narrationAudioSchema>;
export type AudioTrack = NarrationAudio & { url: string };
export type AudioState =
  | { status: "missing" }
  | { status: "generating" }
  | { status: "failed"; message: string }
  | { status: "ready"; track: AudioTrack };

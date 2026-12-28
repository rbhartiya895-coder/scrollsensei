import { z } from "zod";

export const librarySearchRequest = z.strictObject({
  query: z.string().trim().min(3).max(240).regex(/[^\p{Z}\p{C}]/u),
});

export type LibrarySearchRequest = z.infer<typeof librarySearchRequest>;

export type LibrarySearchResponse = {
  matches: { lessonId: string; title: string; topic: string }[];
  searched: number;
  scopeLimited: boolean;
};

export type LibrarySearchError = {
  code: "origin" | "signed_out" | "onboarding_required" | "invalid_request" | "paused"
    | "cooldown" | "daily_limit" | "provider_busy" | "provider_timeout" | "unavailable";
  message: string;
};

import { z } from "zod";
import { themes } from "@/config/themes";

import { lessonLanguageCodes, lessonLanguages } from "@/lib/lessons/languages";

export const languages = { ...lessonLanguages, hinglish: "Hinglish" } as const;
const languageSchema = z.enum([...lessonLanguageCodes, "hinglish"]);
const themeSchema = z.enum(themes.map(({ id }) => id));

export const nicknameSchema = z.string().trim().refine((nickname) => {
  const length = Array.from(nickname).length;
  return length >= 2 && length <= 24 && !/[\p{Cc}]/u.test(nickname);
}, "Choose a nickname with 2 to 24 characters and no control characters.");

export const profilePreferencesSchema = z.strictObject({
  nickname: nicknameSchema,
  preferred_language: languageSchema,
});

export const profileUpdateSchema = z.union([
  profilePreferencesSchema,
  z.strictObject({ preferred_language: languageSchema }),
  z.strictObject({ selected_theme: themeSchema }),
]);

export const profileSchema = profilePreferencesSchema.extend({
  elo: z.int().nonnegative(),
  streak_days: z.int().nonnegative(),
  longest_streak: z.int().nonnegative(),
  streak_shields: z.int().nonnegative(),
  selected_theme: themeSchema,
});

export type Profile = z.infer<typeof profileSchema>;
export type ProfileUpdate = z.input<typeof profileUpdateSchema>;

export type ProfileState =
  | { status: "ready"; profile: Profile }
  | { status: "guest" | "pending"; expired?: boolean }
  | { status: "unconfigured" }
  | { status: "unavailable"; message: string };

export type ProfileActionResult =
  | { status: "ready"; profile: Profile }
  | { status: "session-required" }
  | { status: "error"; message: string };

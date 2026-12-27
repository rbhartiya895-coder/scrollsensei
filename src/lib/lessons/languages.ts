import { z } from "zod";
import type { NarrationLanguage } from "../audio/contracts";

export const lessonLanguages = {
  en: "English", hi: "हिन्दी (Hindi)", bn: "বাংলা (Bengali)", ta: "தமிழ் (Tamil)",
  te: "తెలుగు (Telugu)", gu: "ગુજરાતી (Gujarati)", kn: "ಕನ್ನಡ (Kannada)",
  ml: "മലയാളം (Malayalam)", mr: "मराठी (Marathi)", pa: "ਪੰਜਾਬੀ (Punjabi)", or: "ଓଡ଼ିଆ (Odia)",
} satisfies Record<NarrationLanguage, string>;

export type LessonLanguage = keyof typeof lessonLanguages;
export const lessonLanguageCodes = Object.keys(lessonLanguages) as LessonLanguage[];
export const lessonLanguageSchema = z.enum(lessonLanguageCodes);

const scripts: Record<LessonLanguage, RegExp> = {
  en: /\p{Script=Latin}/u, hi: /\p{Script=Devanagari}/u, bn: /\p{Script=Bengali}/u,
  ta: /\p{Script=Tamil}/u, te: /\p{Script=Telugu}/u, gu: /\p{Script=Gujarati}/u,
  kn: /\p{Script=Kannada}/u, ml: /\p{Script=Malayalam}/u, mr: /\p{Script=Devanagari}/u,
  pa: /\p{Script=Gurmukhi}/u, or: /\p{Script=Oriya}/u,
};

export function hasLessonScript(language: LessonLanguage, text: string) {
  return scripts[language].test(text);
}

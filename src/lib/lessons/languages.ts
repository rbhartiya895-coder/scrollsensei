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

/** The one language a lesson was written in, or null for the alternating English and Hindi format. */
export function writtenLanguage(narration: { language: LessonLanguage }[]) {
  const [first] = narration;
  return first && narration.every(({ language }) => language === first.language) ? first.language : null;
}

const scripts: Record<LessonLanguage, RegExp> = {
  en: /\p{Script=Latin}/u, hi: /\p{Script=Devanagari}/u, bn: /\p{Script=Bengali}/u,
  ta: /\p{Script=Tamil}/u, te: /\p{Script=Telugu}/u, gu: /\p{Script=Gujarati}/u,
  kn: /\p{Script=Kannada}/u, ml: /\p{Script=Malayalam}/u, mr: /\p{Script=Devanagari}/u,
  pa: /\p{Script=Gurmukhi}/u, or: /\p{Script=Oriya}/u,
};

export function hasLessonScript(language: LessonLanguage, text: string) {
  if (language !== "en") return scripts[language].test(text);
  // Indian languages often keep a few Latin names, so one Latin letter says nothing about English. Most of them must be Latin.
  const letters = text.match(/[\p{L}\p{M}]/gu) ?? [];
  return letters.filter((letter) => scripts.en.test(letter)).length * 2 > letters.length;
}

// Common Hindi words in Latin letters. None of them is an English word, so two or more mean the text is Hinglish.
const romanHindi = /\b(?:hai|hain|nahi|nahin|kya|kyunki|aur|aap|aapko|lekin|matlab|karna|karte)\b/g;

export function readsAsEnglish(text: string) {
  // A bare number or date has no letters and reads the same in every language.
  return (!/\p{L}/u.test(text) || hasLessonScript("en", text)) && !/\p{Script=Devanagari}/u.test(text) && new Set(text.toLowerCase().match(romanHindi)).size < 2;
}

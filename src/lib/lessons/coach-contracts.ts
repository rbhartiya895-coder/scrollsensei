import type { LessonView } from "./contracts";
import { lessonLanguages, type LessonLanguage } from "./languages";

/** A plain cross-site link or image cannot send this, so only the app's own code can spend a session. */
export const coachHeader = "x-scrollsensei-coach";
export const coachSeconds = 170;
export const coachTextLimit = 3_000;

export const coachProblems = ["paused", "busy", "limit", "unavailable"] as const;
export type CoachProblem = (typeof coachProblems)[number];

/** Everything Sensei is told. Quiz questions, answers and player details never belong here. */
export function coachContext(lesson: Pick<LessonView, "title" | "takeaways" | "practicalAction" | "narration">, language: LessonLanguage | null) {
  // The agent is tested in English. Hindi chapters open in Hindi, and other languages are named for it to follow.
  const hindi = language === "hi";
  const title = lesson.title.trim();
  return {
    agent_variables: {
      chapter_title: title,
      chapter_points: [...lesson.takeaways, lesson.practicalAction].map((point, index) => `${index + 1}. ${point}`).join("\n"),
      chapter_text: lesson.narration.map(({ text }) => text).join("\n").slice(0, coachTextLimit),
      reader_language: language ? lessonLanguages[language] : "English and Hindi",
    } satisfies Record<string, string>,
    initial_language_name: hindi ? "Hindi" as const : "English" as const,
    initial_bot_message: hindi
      ? `नमस्ते! मैं सेंसेई हूँ। चलिए "${title}" पर बात करते हैं। इस चैप्टर की मुख्य बात अपने शब्दों में समझाइए।`
      : `Hi, I'm Sensei. Let's talk about "${title}". Explain the main idea to me in your own words.`,
  };
}

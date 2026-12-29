import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { SarvamError } from "../sarvam/client";
import { translateText, translationModel } from "../sarvam/sprint-rest";
import { difficulty, type LessonView } from "./contracts";
import { hasLessonScript, lessonLanguageSchema, readsAsEnglish, writtenLanguage, type LessonLanguage } from "./languages";
import { mergeNarration } from "./merge-narration";

const nonempty = z.string().trim().min(1).max(2_400);
const uniqueChoices = z.array(nonempty).length(4).refine((choices) =>
  new Set(choices.map((choice) => choice.normalize("NFKC").toLowerCase())).size === 4);
const localizedLesson = z.strictObject({
  id: z.string().min(1),
  title: nonempty,
  topic: nonempty,
  narration: z.array(z.strictObject({ language: lessonLanguageSchema, text: nonempty })).min(2).max(6),
  takeaways: z.array(nonempty).length(3),
  practicalAction: nonempty,
  questions: z.array(z.strictObject({
    id: z.uuid(), difficulty, prompt: nonempty, choices: uniqueChoices,
  })).length(5),
});

export function translationKey(lesson: LessonView, language: LessonLanguage) {
  // Version 1 joined both halves of a bilingual lesson into English, which told everything twice. Other saved translations stay valid.
  const version = language === "en" && writtenLanguage(lesson.narration) === null ? 2 : 1;
  return createHash("sha256").update(JSON.stringify([version, translationModel, language, lesson])).digest("hex");
}

function validate(original: LessonView, raw: unknown, language: LessonLanguage): LessonView {
  const localized = localizedLesson.safeParse(raw);
  if (!localized.success || Buffer.byteLength(JSON.stringify(localized.data)) > 92_000 || localized.data.id !== original.id ||
      !(localized.data.narration.length === original.narration.length ||
        // Merging a bilingual lesson can take fewer passages than its two halves had together.
        (writtenLanguage(original.narration) === null && localized.data.narration.length < original.narration.length)) ||
      !localized.data.narration.every((segment) => segment.language === language && hasLessonScript(language, segment.text)) ||
      !localized.data.questions.every((question, index) => question.id === original.questions[index].id &&
        question.difficulty === original.questions[index].difficulty)) throw new SarvamError("invalid_response");
  return localized.data;
}

export function cachedTranslation(original: LessonView, raw: unknown, language: LessonLanguage) {
  return raw === null ? null : validate(original, raw, language);
}

function split(text: string, source: LessonLanguage | "auto") {
  const chunks: string[] = [];
  let current = "";
  for (const { segment } of new Intl.Segmenter(source === "auto" ? undefined : source, { granularity: "grapheme" }).segment(text)) {
    if (current.length + segment.length > 1_000) {
      const boundary = current.lastIndexOf(" ");
      if (boundary > 750) {
        chunks.push(current.slice(0, boundary));
        current = current.slice(boundary + 1);
      } else {
        chunks.push(current);
        current = "";
      }
    }
    current += segment;
  }
  if (current.trim()) chunks.push(current.trim());
  if (chunks.length > 2 || chunks.some((chunk) => chunk.length > 1_000)) throw new SarvamError("request_rejected");
  return chunks;
}

export async function translateLesson(original: LessonView, language: LessonLanguage, provider = translateText, merge = mergeNarration): Promise<LessonView> {
  const cancellation = new AbortController();
  const signal = AbortSignal.any([cancellation.signal, AbortSignal.timeout(102_000)]);
  const queue: Array<() => Promise<void>> = [];
  const written = writtenLanguage(original.narration) ?? "auto";

  function enqueue(text: string, apply: (value: string) => void, source: LessonLanguage | "auto" = written) {
    // The bilingual format already has its title, takeaways and questions in English. Only the Hindi parts need translating.
    if (source === language || (language === "en" && source === "auto" && readsAsEnglish(text))) {
      apply(text);
      return;
    }
    const chunks = split(text, source);
    const output = new Array<string>(chunks.length);
    let remaining = chunks.length;
    chunks.forEach((chunk, index) => queue.push(async () => {
      output[index] = await provider(chunk, language, source, signal);
      if (--remaining === 0) apply(output.join(" "));
    }));
  }

  // A bilingual lesson tells much of its story in both languages, so translate one merged explanation instead of both halves.
  const narration = written === "auto"
    ? (await merge(original.narration, signal)).map((text) => ({ language: "en" as const, text }))
    : original.narration;
  const result = { ...structuredClone(original), narration: structuredClone(narration) as LessonView["narration"] };
  enqueue(original.title, (text) => { result.title = text; });
  enqueue(original.topic, (text) => { result.topic = text; });
  enqueue(original.practicalAction, (text) => { result.practicalAction = text; });
  original.takeaways.forEach((value, index) => enqueue(value, (text) => { result.takeaways[index] = text; }));
  narration.forEach((segment, index) => enqueue(segment.text, (text) => {
    result.narration[index] = { language, text };
  }, segment.language));
  original.questions.forEach((question, index) => {
    const target = result.questions[index];
    enqueue(question.prompt, (text) => { target.prompt = text; });
    question.choices.forEach((choice, position) => enqueue(choice, (text) => { target.choices[position] = text; }));
  });

  if (queue.length > 43) throw new SarvamError("request_rejected");
  try {
    for (let offset = 0; offset < queue.length; offset += 4) {
      await Promise.all(queue.slice(offset, offset + 4).map((execute) => execute()));
    }
    return validate(original, result, language);
  } finally {
    cancellation.abort();
  }
}

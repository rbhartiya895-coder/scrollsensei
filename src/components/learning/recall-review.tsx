"use client";

import { Compass, PencilLine } from "lucide-react";
import { useState } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import type { LessonLanguage } from "@/lib/lessons/languages";
import type { RecallReview as Review, RecallReviewRequest } from "@/lib/lessons/review-contracts";

type ErrorKind = "paused" | "busy" | "limit" | "unavailable";
type Outcome = { review: Review } | { error: ErrorKind };
export type RequestReview = (input: RecallReviewRequest) => Promise<Outcome>;

const shortest = 15;
const longest = 1_200;

function reviewLesson(lessonId: string): RequestReview {
  return async (input) => {
    const response = await fetch(`/api/lessons/${lessonId}/review`, {
      method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
      body: JSON.stringify(input), signal: AbortSignal.timeout(50_000),
    });
    const body = await response.json().catch(() => null);
    if (response.ok && (body?.mode === "general" || body?.mode === "targeted")) return { review: body };
    if (body?.code === "paused") return { error: "paused" };
    return { error: response.status === 409 ? "busy" : response.status === 429 ? "limit" : "unavailable" };
  };
}

/** Optional practice after a recall. It never touches grades, Elo, streaks or lesson progress. */
export function RecallReview({ lessonId, transcript, language, lessonLanguage, takeaways, disabled = false, onPractise, request }: {
  lessonId: string; transcript: string; language: LessonLanguage; lessonLanguage?: LessonLanguage;
  /** In the order shown on the page. Translations keep the saved order. */
  takeaways: string[]; disabled?: boolean; onPractise: () => void; request?: RequestReview;
}) {
  const { language: interfaceLanguage } = useLanguage();
  const text = useText().recallReview;
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<(Outcome & { transcript: string }) | null>(null);
  const recall = transcript.trim();
  const error = result && "error" in result ? result.error : null;
  // The exercise stays in view while the reader rewrites. A changed recall can ask again.
  const review = result && "review" in result ? result.review : null;
  const answered = review !== null && result?.transcript === recall;
  const takeaway = review?.mode === "targeted" ? takeaways[review.takeawayIndex] : undefined;
  const fits = recall.length >= shortest && recall.length <= longest;

  async function ask() {
    if (pending) return;
    setPending(true);
    setResult(null);
    const outcome = await (request ?? reviewLesson(lessonId))({ transcript: recall, language })
      .catch((): Outcome => ({ error: "unavailable" }));
    setResult({ ...outcome, transcript: recall });
    setPending(false);
  }

  return <section className="recall-review" lang={interfaceLanguage} aria-label={text.title}>
    <h3><Compass size={20} aria-hidden="true" /> {text.title}</h3>
    <p>{text.intro}</p>
    {!answered && error !== "paused" && <>
      <Button disabled={disabled || pending || !fits} onClick={() => void ask()}>{pending ? text.choosing : text.ask}</Button>
      <p className="library-search-note">{recall.length > longest ? text.tooLong : fits ? text.disclosure : text.tooShort}</p>
    </>}
    <div role="status" aria-busy={pending}>
      {pending && <SenseiCompanion mood="think" line={text.choosing} />}
      {error && <p>{text.errors[error]}</p>}
      {review && <div className="review-exercise">
        <p><strong>{takeaway ? text.targeted : text.general}</strong></p>
        {takeaway && <blockquote lang={lessonLanguage}>{takeaway}</blockquote>}
        <p>{takeaway ? text.targetedTask : text.generalTask}</p>
      </div>}
    </div>
    {answered && <Button onClick={onPractise}><PencilLine size={18} aria-hidden="true" /> {text.practise}</Button>}
  </section>;
}

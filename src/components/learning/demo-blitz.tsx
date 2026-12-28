"use client";

import { useState } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import type { LessonQuestion } from "@/lib/lessons/contracts";
import { sampleBlitz } from "@/lib/lessons/sample-rounds";
import { ChapterBlitz } from "./chapter-blitz";

/** Public demo round: same screen as the real one, graded by the demo endpoint, never saved or scored. */
export function DemoBlitz({ english, hindi }: { english: LessonQuestion[]; hindi: LessonQuestion[] }) {
  const { language } = useLanguage();
  const { home: text } = useText();
  const questions = language === "hi" ? hindi : english;
  const [round, setRound] = useState(() => ({ number: 0, play: sampleBlitz(english) }));
  return <>
    <h1>{text.blitz[0]}</h1>
    <p>{text.demoTitle}</p>
    <ChapterBlitz key={round.number} demo lessonId="demo" questions={questions} request={round.play}
      onReplay={() => setRound({ number: round.number + 1, play: sampleBlitz(english) })} />
  </>;
}

"use client";

import { useState } from "react";
import type { VisibleLesson } from "@/lib/lessons/contracts";
import type { LessonLanguage } from "@/lib/lessons/languages";
import { LessonAudio, type LessonAudioSource } from "./lesson-audio";

export function NarratedExplanation({ narration, source, language }: {
  narration: VisibleLesson["narration"]; source?: LessonAudioSource; language?: LessonLanguage;
}) {
  const [active, setActive] = useState<number | null>(null);
  return <>
    {source ? <LessonAudio source={source} onSegment={setActive} language={language} /> :
      <p className="lesson-audio-status">Prerecorded narration is available in Tamil and in the original lesson.</p>}
    <section aria-labelledby="explanation-title">
      <h2 id="explanation-title">{language ? "Lesson explanation" : "Bilingual explanation"}</h2>
      {narration.map(({ language, text }, index) => <p className="narration-segment" lang={language} key={index}
        aria-current={active === index ? "true" : undefined}>{text}</p>)}
    </section>
  </>;
}

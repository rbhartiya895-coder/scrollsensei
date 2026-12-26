"use client";

import { useState } from "react";
import type { LessonContent } from "@/lib/lessons/contracts";
import { LessonAudio, type LessonAudioSource } from "./lesson-audio";

export function NarratedExplanation({ narration, source }: { narration: LessonContent["narration"]; source: LessonAudioSource }) {
  const [active, setActive] = useState<number | null>(null);
  return <>
    <LessonAudio source={source} onSegment={setActive} />
    <section aria-labelledby="explanation-title">
      <h2 id="explanation-title">Bilingual explanation</h2>
      {narration.map(({ language, text }, index) => <p className="narration-segment" lang={language} key={index}
        aria-current={active === index ? "true" : undefined}>{text}</p>)}
    </section>
  </>;
}

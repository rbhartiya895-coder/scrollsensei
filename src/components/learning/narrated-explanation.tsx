"use client";

import { useState } from "react";
import type { VisibleLesson } from "@/lib/lessons/contracts";
import type { LessonLanguage } from "@/lib/lessons/languages";
import { LessonAudio, type LessonAudioSource } from "./lesson-audio";

export function NarratedExplanation({ narration, source, language, listening, checkingAudio, missing, playOnLoad, onPlaybackChange }: {
  narration: VisibleLesson["narration"]; source?: LessonAudioSource; language?: LessonLanguage; listening: boolean;
  checkingAudio: boolean; missing?: string | null; playOnLoad: boolean; onPlaybackChange: (playing: boolean) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  return <>
    {source ? <LessonAudio source={source} onSegment={setActive} language={language}
      playOnLoad={playOnLoad} onPlaybackChange={onPlaybackChange} /> :
      listening && <p className="lesson-audio-status" role="status">
        {checkingAudio ? "Checking for saved narration…" : missing ? `Translate this lesson first to hear it in ${missing}.` : "Narration is unavailable for this language."}
      </p>}
    {listening && source && active !== null && active >= 0 && narration[active] && <section className="narration-caption" aria-label="Current spoken segment" aria-live="off">
      <p key={active} data-active="true" lang={narration[active].language}>{narration[active].text}</p>
      <small>Captions follow recorded segments.</small>
    </section>}
    <section aria-labelledby="explanation-title">
      <h2 id="explanation-title">{language ? "Lesson explanation" : "Bilingual explanation"}</h2>
      {narration.map(({ language, text }, index) => <p className="narration-segment" lang={language} key={index}
        aria-current={active === index ? "true" : undefined}>{text}</p>)}
    </section>
  </>;
}

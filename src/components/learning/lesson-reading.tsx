import { Card } from "@/components/ui/card";
import type { VisibleLesson } from "@/lib/lessons/contracts";
import type { LessonLanguage } from "@/lib/lessons/languages";
import type { LessonAudioSource } from "./lesson-audio";
import { LessonVisual } from "./lesson-visual";
import { TakeawayCards } from "./takeaway-cards";
import { NarratedExplanation } from "./narrated-explanation";

export type LearningMode = "Read" | "Visual" | "Listen";

export function LessonReading({ lesson, audio, language, mode, missing, checkingAudio, playOnLoad, onPlaybackChange }: {
  lesson: VisibleLesson; audio?: LessonAudioSource; language?: LessonLanguage; mode: LearningMode; missing?: string | null;
  checkingAudio: boolean; playOnLoad: boolean; onPlaybackChange: (playing: boolean) => void;
}) {
  return <Card as="article" className="lesson-reading">
    <p className="section-label" lang={language}>{lesson.topic}</p>
    <h1 lang={language}>{lesson.title}</h1>
    {mode === "Visual" ? <LessonVisual lesson={lesson} language={language} /> : <>
      <NarratedExplanation narration={lesson.narration} source={mode === "Listen" ? audio : undefined}
        language={language} listening={mode === "Listen"} checkingAudio={checkingAudio} missing={missing}
        playOnLoad={playOnLoad} onPlaybackChange={onPlaybackChange} />
      <section aria-labelledby="takeaways-title">
        <h2 id="takeaways-title">Key takeaways</h2>
        <TakeawayCards takeaways={lesson.takeaways} language={language} />
      </section>
      <section aria-labelledby="action-title" className="lesson-answer">
        <h2 id="action-title">Put it into practice</h2><p lang={language}>{lesson.practicalAction}</p>
      </section>
    </>}
  </Card>;
}

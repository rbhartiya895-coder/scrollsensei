import { Card } from "@/components/ui/card";
import type { VisibleLesson } from "@/lib/lessons/contracts";
import type { LessonLanguage } from "@/lib/lessons/languages";
import type { LessonAudioSource } from "./lesson-audio";
import { NarratedExplanation } from "./narrated-explanation";

export function LessonReading({ lesson, audio, language }: { lesson: VisibleLesson; audio?: LessonAudioSource; language?: LessonLanguage }) {
  return <Card as="article" className="lesson-reading">
    <p className="section-label" lang={language}>{lesson.topic}</p>
    <h1 lang={language}>{lesson.title}</h1>
    <NarratedExplanation narration={lesson.narration} source={audio} language={language} />
    <section aria-labelledby="takeaways-title">
      <h2 id="takeaways-title">Key takeaways</h2>
      <ul lang={language}>{lesson.takeaways.map((text) => <li key={text}>{text}</li>)}</ul>
    </section>
    <section aria-labelledby="action-title" className="lesson-answer">
      <h2 id="action-title">Put it into practice</h2><p lang={language}>{lesson.practicalAction}</p>
    </section>
  </Card>;
}

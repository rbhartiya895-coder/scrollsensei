import { Card } from "@/components/ui/card";
import type { LessonContent } from "@/lib/lessons/contracts";
import type { LessonAudioSource } from "./lesson-audio";
import { NarratedExplanation } from "./narrated-explanation";

export function LessonReading({ lesson, audio }: { lesson: LessonContent; audio: LessonAudioSource }) {
  return <Card as="article" className="lesson-reading">
    <p className="section-label">{lesson.topic}</p>
    <h1>{lesson.title}</h1>
    <NarratedExplanation narration={lesson.narration} source={audio} />
    <section aria-labelledby="takeaways-title">
      <h2 id="takeaways-title">Key takeaways</h2>
      <ul>{lesson.takeaways.map((text) => <li key={text}>{text}</li>)}</ul>
    </section>
    <section aria-labelledby="action-title" className="lesson-answer">
      <h2 id="action-title">Put it into practice</h2><p>{lesson.practicalAction}</p>
    </section>
  </Card>;
}

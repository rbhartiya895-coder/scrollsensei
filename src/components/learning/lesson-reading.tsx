import { Card } from "@/components/ui/card";
import type { LessonContent } from "@/lib/lessons/contracts";

export function LessonReading({ lesson }: { lesson: LessonContent }) {
  return <Card as="article" className="lesson-reading">
    <p className="section-label">{lesson.topic}</p>
    <h1>{lesson.title}</h1>
    <section aria-labelledby="explanation-title">
      <h2 id="explanation-title">Bilingual explanation</h2>
      {lesson.narration.map(({ language, text }, index) => <p lang={language} key={index}>{text}</p>)}
    </section>
    <section aria-labelledby="takeaways-title">
      <h2 id="takeaways-title">Key takeaways</h2>
      <ul>{lesson.takeaways.map((text) => <li key={text}>{text}</li>)}</ul>
    </section>
    <section aria-labelledby="action-title" className="lesson-answer">
      <h2 id="action-title">Put it into practice</h2><p>{lesson.practicalAction}</p>
    </section>
  </Card>;
}

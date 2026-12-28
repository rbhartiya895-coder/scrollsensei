import { ArrowDown, BookOpen, Lightbulb, Map } from "lucide-react";
import type { CSSProperties } from "react";
import type { VisibleLesson } from "@/lib/lessons/contracts";
import type { LessonLanguage } from "@/lib/lessons/languages";

export function LessonVisual({ lesson, language }: { lesson: VisibleLesson; language?: LessonLanguage }) {
  return <div className="lesson-visual">
    <section className="concept-map" aria-labelledby="concept-map-title">
      <h2 id="concept-map-title"><Map size={22} aria-hidden="true" /> Concept map</h2>
      <div className="concept-topic" lang={language}>{lesson.topic}</div>
      <ArrowDown className="concept-connector" size={20} aria-hidden="true" />
      <ul className="concept-branches" aria-label="Key takeaways" lang={language}>
        {lesson.takeaways.map((takeaway, index) => <li key={index} style={{ "--order": index } as CSSProperties}>{takeaway}</li>)}
      </ul>
    </section>
    <section className="concept-breakdown" aria-labelledby="concept-breakdown-title">
      <h2 id="concept-breakdown-title"><BookOpen size={21} aria-hidden="true" /> Concept breakdown</h2>
      {lesson.narration.map((segment, index) => <details key={index} className="concept-card">
        <summary>Part {index + 1}</summary>
        <p lang={segment.language}>{segment.text}</p>
      </details>)}
    </section>
    <section aria-labelledby="visual-application-title" className="concept-application">
      <h2 id="visual-application-title"><Lightbulb size={22} aria-hidden="true" /> Example application</h2>
      <p lang={language}>{lesson.practicalAction}</p>
    </section>
  </div>;
}

import { LessonQuiz } from "@/components/learning/lesson-quiz";
import { LessonReading } from "@/components/learning/lesson-reading";
import { ButtonLink } from "@/components/ui/button";
import { demoLesson } from "@/lib/lessons/demo";

export const metadata = { title: "Free demo lesson | ScrollSensei" };

export default function DemoPage() {
  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <ButtonLink href="/" variant="quiet">Back to home</ButtonLink>
    <p>Free demo lesson · 5 practice questions</p>
    <LessonReading lesson={demoLesson} />
    <LessonQuiz lesson={demoLesson} answers={{}} answerUrl="/api/demo/answer" />
  </main>;
}

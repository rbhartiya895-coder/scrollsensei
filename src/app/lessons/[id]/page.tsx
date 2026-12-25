import { notFound } from "next/navigation";
import { z } from "zod";
import { LessonQuiz } from "@/components/learning/lesson-quiz";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { lessonStore, LessonStoreError } from "@/lib/lessons/store";
import { getProfileAccess } from "@/lib/supabase/profiles";

export const metadata = { title: "Reading lesson | ScrollSensei" };

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const access = await getProfileAccess();
  if (access.status === "guest") notFound();

  let opened;
  try {
    if (access.status !== "authenticated") throw new LessonStoreError();
    opened = await lessonStore(access.userId).open(id);
  } catch (error) {
    if (!(error instanceof LessonStoreError)) throw error;
    return <main id="main-content" className="shell lesson-page">
      <h1>Lesson unavailable</h1><p>Check your connection and try again.</p>
      <ButtonLink href={`/lessons/${id}`} variant="quiet">Try again</ButtonLink>
    </main>;
  }
  if (!opened) notFound();
  const { lesson, answers } = opened;

  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <ButtonLink href="/#lesson-studio-title" variant="quiet">Back to saved lessons</ButtonLink>
    <Card as="article" className="lesson-reading">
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
    </Card>
    <LessonQuiz lesson={lesson} answers={answers} />
  </main>;
}

import { notFound } from "next/navigation";
import { z } from "zod";
import { LessonQuiz } from "@/components/learning/lesson-quiz";
import { LessonReading } from "@/components/learning/lesson-reading";
import { ButtonLink } from "@/components/ui/button";
import { liveAiEnabled } from "@/lib/deployment";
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
    <LessonReading lesson={lesson} audio={{ endpoint: `/api/lessons/${id}/audio`, liveEnabled: liveAiEnabled() }} />
    <LessonQuiz lesson={lesson} answers={answers} />
  </main>;
}

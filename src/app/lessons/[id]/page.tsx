import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { LessonWorkspace } from "@/components/learning/lesson-workspace";
import { DuelInvitation } from "@/components/learning/duel-invitation";
import { MarkLessonRead } from "@/components/learning/mark-lesson-read";
import { ButtonLink } from "@/components/ui/button";
import { liveAiEnabled, recallReviewEnabled, voiceCoachEnabled } from "@/lib/deployment";
import { extendedLessonStore } from "@/lib/lessons/extended-store";
import { lessonStore, LessonStoreError } from "@/lib/lessons/store";
import { voiceAgentConfigured } from "@/lib/sarvam/voice-agent";
import { getLearningAccess } from "@/lib/supabase/profiles";

export const metadata = { title: "Reading lesson | ScrollSensei" };

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const access = await getLearningAccess();
  if (access.status === "onboarding") redirect("/onboarding");
  if (access.status === "guest") notFound();

  let opened;
  let note;
  let reward;
  try {
    if (access.status !== "authenticated") throw new LessonStoreError();
    const lessons = lessonStore(access.userId);
    const saved = extendedLessonStore(access.userId, id).note().then(
      (savedNote) => ({ savedNote, notesUnavailable: false }),
      () => ({ savedNote: null, notesUnavailable: true }),
    );
    [opened, note, reward] = await Promise.all([lessons.open(id), saved, lessons.chapterReward(id)]);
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
    <ButtonLink href="/library" variant="quiet">Back to my library</ButtonLink>
    <ButtonLink href={`/lessons/${id}/blitz`} variant="raised">Chapter Blitz</ButtonLink>
    <LessonWorkspace original={lesson} answers={answers} reward={reward} note={note} liveEnabled={liveAiEnabled()} reviewEnabled={recallReviewEnabled()} coachEnabled={voiceCoachEnabled() && voiceAgentConfigured()}
      originalAudio={{ endpoint: `/api/lessons/${id}/audio`, liveEnabled: liveAiEnabled() }} />
    {access.status === "authenticated" && !access.anonymous && <DuelInvitation lessonId={id} />}
    <MarkLessonRead lessonId={id} initiallyRead={opened.read} />
  </main>;
}

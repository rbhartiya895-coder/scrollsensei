import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ChapterBlitz } from "@/components/learning/chapter-blitz";
import { ButtonLink } from "@/components/ui/button";
import { lessonStore } from "@/lib/lessons/store";
import { getLearningAccess } from "@/lib/supabase/profiles";

export const metadata = { title: "Chapter Blitz | ScrollSensei" };

export default async function BlitzPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const access = await getLearningAccess();
  if (access.status === "onboarding") redirect("/onboarding");
  if (access.status === "guest") notFound();
  const opened = access.status === "authenticated"
    ? await lessonStore(access.userId).open(id).catch(() => undefined)
    : undefined;
  if (opened === null) notFound();

  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <ButtonLink href={`/lessons/${id}`} variant="quiet" transitionTypes={["nav-back"]}>Back to lesson and practice</ButtonLink>
    <h1>Chapter Blitz</h1>
    {opened ? <>
      <p>{opened.lesson.title}</p>
      <ChapterBlitz lessonId={id} questions={opened.lesson.questions} />
    </> : <p role="alert">Chapter Blitz is unavailable. Try refreshing the page.</p>}
  </main>;
}

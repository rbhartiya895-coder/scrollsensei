import { redirect } from "next/navigation";
import { HomeView } from "@/components/home/home-view";
import { LearningWorkspace } from "@/components/learning/lesson-studio";
import { liveAiEnabled } from "@/lib/deployment";
import { readLibrary } from "@/lib/library";
import { getLearningAccess } from "@/lib/supabase/profiles";

/** The lesson the player has started but not finished, otherwise the first one still unread. */
async function nextLesson() {
  const access = await getLearningAccess();
  if (access.status === "onboarding") redirect("/onboarding");
  if (access.status !== "authenticated") return null;
  const library = await readLibrary(access.userId).catch(() => null);
  const open = library?.lessons.filter(({ answered }) => answered < 5) ?? [];
  const lesson = open.find(({ answered }) => answered > 0) ?? open[0];
  return lesson ? { id: lesson.id, title: lesson.title, answered: lesson.answered } : null;
}

export default async function HomePage() {
  const lesson = await nextLesson();
  const live = liveAiEnabled();
  return (
    <main className="shell" id="main-content" tabIndex={-1}>
      <HomeView lesson={lesson} />
      {live && <div className="lesson-page"><LearningWorkspace liveEnabled /></div>}
    </main>
  );
}

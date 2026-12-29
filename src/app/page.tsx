import { redirect } from "next/navigation";
import { HomeView } from "@/components/home/home-view";
import { LessonMaker } from "@/components/learning/lesson-maker";
import { liveAiEnabled } from "@/lib/deployment";
import { readLibrary } from "@/lib/library";
import { getLearningAccess } from "@/lib/supabase/profiles";

type Library = Awaited<ReturnType<typeof readLibrary>>;

/** The lesson the player has started but not finished, otherwise the first one still unread. */
function nextLesson({ lessons }: Library) {
  const open = lessons.filter(({ answered }) => answered < 5);
  const lesson = open.find(({ answered }) => answered > 0) ?? open[0];
  return lesson ? { id: lesson.id, title: lesson.title, answered: lesson.answered } : null;
}

/** The PDF picked in the library, otherwise the newest upload if it never became a lesson. */
function waitingPdf({ books, lessons }: Library, picked: unknown) {
  const newest = books[0];
  const book = books.find(({ id, status }) => id === picked && status === "completed") ??
    (newest && newest.status !== "failed" && !lessons.some((lesson) => lesson.document_job_id === newest.id) ? newest : null);
  return book ? { id: book.id, name: book.original_name } : null;
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ pdf?: string | string[] }> }) {
  const access = await getLearningAccess();
  if (access.status === "onboarding") redirect("/onboarding");
  const library = access.status === "authenticated" ? await readLibrary(access.userId).catch(() => null) : null;
  const { pdf } = await searchParams;
  return (
    <main className="shell" id="main-content" tabIndex={-1}>
      <HomeView lesson={library && nextLesson(library)}
        maker={liveAiEnabled() ? <LessonMaker waiting={library && waitingPdf(library, pdf)} /> : null} />
    </main>
  );
}

import { Check, FileText, FileUp, LibraryBig } from "lucide-react";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { LibrarySearch } from "@/components/library/library-search";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { librarySearchEnabled, liveAiEnabled } from "@/lib/deployment";
import { readLibrary } from "@/lib/library";
import { getLearningAccess } from "@/lib/supabase/profiles";

export const metadata = { title: "My library | ScrollSensei" };

type Library = Awaited<ReturnType<typeof readLibrary>>;
type Stage = "started" | "new" | "finished";

const stages: Record<Stage, { label: string; action: string }> = {
  started: { label: "In progress", action: "Continue" },
  new: { label: "Not started", action: "Start lesson" },
  finished: { label: "Finished", action: "Read again" },
};
const order: Stage[] = ["started", "new", "finished"];

function stageOf({ read_at, answered }: Library["lessons"][number]): Stage {
  return answered === 5 ? "finished" : read_at || answered ? "started" : "new";
}

export default async function LibraryPage() {
  const access = await getLearningAccess();
  if (access.status === "onboarding") redirect("/onboarding");
  if (access.status === "guest") redirect("/profile");
  const library = access.status === "authenticated" ? await readLibrary(access.userId).catch(() => null) : null;
  const live = liveAiEnabled();
  const lessons = library?.lessons.map((lesson) => ({ ...lesson, stage: stageOf(lesson) }))
    .sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage)) ?? [];
  const unused = library?.books.filter(({ id }) => !lessons.some((lesson) => lesson.document_job_id === id)) ?? [];

  return <main id="main-content" className="shell lesson-page personal-library" tabIndex={-1}>
    <header className="library-heading">
      <LibraryBig size={34} aria-hidden="true" />
      <div><h1>My library</h1><p>Every chapter you turn into a lesson is kept here.</p></div>
      {live && lessons.length > 0 && <ButtonLink href="/#make-lesson"><FileUp size={19} aria-hidden="true" /> Make a new lesson</ButtonLink>}
    </header>
    {!library ? <p role="alert">Your library could not be loaded. Try refreshing the page.</p> : <>
      {librarySearchEnabled() && lessons.length > 0 && <LibrarySearch />}
      <section aria-labelledby="library-lessons">
        <h2 id="library-lessons">My lessons</h2>
        {lessons.length === 0 ? <Card className="library-empty">
          <p><strong>No lessons yet.</strong> {live ? "Upload a chapter and your first lesson will appear here." : "New lessons are paused right now. The sample lesson is ready to try."}</p>
          <div className="action-row">
            {live && <ButtonLink href="/#make-lesson" className="cta">Make my first lesson</ButtonLink>}
            <ButtonLink href="/demo" variant="quiet">Try the sample lesson</ButtonLink>
          </div>
        </Card> : <ul className="lesson-cards">
          {lessons.map(({ id, title, topic, answered, document_job_id, stage }, index) => {
            const book = library.books.find((item) => item.id === document_job_id);
            return <li key={id} style={{ "--order": index } as CSSProperties}>
              <Card as="article" className="lesson-card" data-stage={stage}>
                <p className="lesson-stage">{stage === "finished" && <Check size={16} aria-hidden="true" />}{stages[stage].label}</p>
                <h3>{title}</h3>
                <p>{topic}</p>
                <Progress value={answered} max={5} label={`${title}, practice questions answered`} />
                <p>{answered} of 5 questions done</p>
                <ButtonLink href={`/lessons/${id}`} variant={stage === "finished" ? "quiet" : "raised"}>
                  {stages[stage].action}<span className="lesson-link-label"> {title}</span>
                </ButtonLink>
                {book && <a className="lesson-source" href={`/library/${book.id}`}><FileText size={16} aria-hidden="true" /> <span>From {book.original_name || "your PDF"}</span></a>}
              </Card>
            </li>;
          })}
        </ul>}
      </section>
      {unused.length > 0 && <section aria-labelledby="library-books">
        <h2 id="library-books">PDFs without a lesson</h2>
        <ul className="library-pdfs">
          {unused.map(({ id, original_name, pages, status }) => {
            const title = original_name || "PDF chapter";
            return <li key={id}><Card as="article" className="library-pdf">
              <FileText size={26} aria-hidden="true" />
              <div><h3><a href={`/library/${id}`}>{title}</a></h3>
                <p>{status === "failed" ? "This PDF could not be read. Try a clearer copy." :
                  status === "completed" ? `${pages ? `${pages} ${pages === 1 ? "page" : "pages"}, ready` : "Ready"} to become a lesson` : "Still being read"}</p></div>
              {live && status === "completed" && <ButtonLink href={`/?pdf=${id}#make-lesson`}>Make a lesson<span className="lesson-link-label"> from {title}</span></ButtonLink>}
            </Card></li>;
          })}
        </ul>
      </section>}
    </>}
  </main>;
}
